// Reads the source of one page without running scripts, as most AI crawlers do, and keeps what the checks need.
import { parse } from 'parse5';

const BLOCK = new Set('address article aside blockquote body caption dd details dialog div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr legend li main nav ol p pre section summary table tbody thead tfoot tr ul video audio picture iframe'.split(' '));
const SKIP = new Set(['script', 'style', 'template', 'noscript', 'svg', 'math', 'object', 'option', 'head', 'title', 'textarea']);
const squeeze = (s) => String(s ?? '').replace(/[\s\u00a0]+/g, ' ').trim();
export const countWords = (s) => (String(s).match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}’'.,₹%/-]*/gu) || []).length;
export const attrsOf = (n) => Object.fromEntries((n.attrs || []).map((a) => [a.name, a.value]));
const lineOf = (n) => n.sourceCodeLocation?.startLine ?? null;
const inner = (n) => (n.childNodes || []).map((c) => (c.nodeName === '#text' ? c.value : inner(c))).join('');
/** What a person or a screen reader gets from a link: its text, a label, or the description of a picture inside. */
const labelOf = (n) => { let t = ''; const go = (x) => { if (x.nodeName === '#text') t += x.value; else if (x.nodeName === 'img') t += ` ${attrsOf(x).alt || ''} `; else if (x.nodeName === 'svg') { const s = (x.childNodes || []).find((c) => c.nodeName === 'title'); t += ` ${attrsOf(x)['aria-label'] || (s ? inner(s) : '')} `; } else if (!['script', 'style'].includes(x.nodeName)) (x.childNodes || []).forEach(go); }; go(n); const a = attrsOf(n); return squeeze(a['aria-label']) || squeeze(t) || squeeze(a.title); };
const unseen = (a) => 'hidden' in a || /display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0(?![.\d]*[1-9])/i.test(a.style || '');

export function decode(bytes, type = '') {
  const said = /charset=["']?([\w-]+)/i.exec(type)?.[1] || /<meta[^>]+charset=["']?([\w-]+)/i.exec(bytes.subarray(0, 2048).toString('latin1'))?.[1] || 'utf-8';
  try { return new TextDecoder(said).decode(bytes); } catch { return bytes.toString('utf8'); }
}
/** Reads the source. Addresses stay as they are written; the reader of the site resolves them. */
export function readHtml(source) {
  const doc = parse(source, { sourceCodeLocationInfo: true });
  const p = { title: null, titles: 0, description: null, canonicals: [], robots: [], lang: null, viewport: null, refresh: null, base: null, hreflang: [], share: {}, metas: {}, blocks: [], links: [], images: [], scripts: [], styles: [], frames: [], sources: [], jsonld: [], forms: [], times: [], parts: {}, comments: [], password: false, shell: null };
  const el = (n, name) => (n.childNodes || []).find((c) => c.nodeName === name), root = el(doc, 'html'), head = el(root, 'head'), body = el(root, 'body') || { childNodes: [] };
  p.lang = attrsOf(root).lang?.trim() || null;
  const hasMain = (function find(n) { return n.nodeName === 'main' || attrsOf(n).role === 'main' || (n.childNodes || []).some(find); })(body);
  let cur = '', at = null; // the running text and the place it belongs to
  const flush = () => { const t = squeeze(cur); if (t && at) p.blocks.push({ t, tag: at.tag, in: at.in, main: at.main, ...(at.level && { level: at.level }), ...(at.hidden && { hidden: true }), ...(at.addr && { addr: true }), line: at.line }); cur = ''; };
  const meta = (a) => {
    const n = (a.name || '').toLowerCase(), pr = (a.property || a.name || '').toLowerCase(), c = a.content ?? '';
    if (n === 'description' && p.description == null) p.description = squeeze(c); if (['robots', 'googlebot', 'bingbot'].includes(n)) p.robots.push(`${n === 'robots' ? '' : `${n}: `}${c}`); if (n === 'viewport') p.viewport = c;
    if ((a['http-equiv'] || '').toLowerCase() === 'refresh') p.refresh = c; if (/^(og|twitter|article):/.test(pr) && !(pr in p.share)) p.share[pr] = squeeze(c); if (n) p.metas[n] ??= squeeze(c).slice(0, 300);
  };
  const walk = (n, ctx) => {
    const name = n.nodeName;
    if (name === '#text') { cur += n.value; return; }
    if (name === '#comment') { const t = squeeze(n.data); if (t.length > 12) p.comments.push(t.slice(0, 500)); return; }
    if (!n.childNodes && !n.attrs) return;
    const a = attrsOf(n), line = lineOf(n);
    if (a.id && ['root', 'app', '__next'].includes(a.id) && !squeeze(inner(n))) p.shell = a.id;
    if (name === 'script') { const type = (a.type || '').toLowerCase().trim(); if (type === 'application/ld+json') { const raw = inner(n); let data, error = null; try { data = JSON.parse(raw); } catch (e) { error = String(e.message).replace(/\s+/g, ' ').slice(0, 160); } p.jsonld.push({ line, raw: raw.length > 60000 ? raw.slice(0, 60000) : raw, data: error ? null : data, error }); } else if (!type || /javascript|module|ecmascript/.test(type)) p.scripts.push({ src: a.src || null, wait: !('async' in a || 'defer' in a || type === 'module'), head: ctx.head, line }); return; }
    if (name === 'meta') return meta(a);
    if (name === 'title') { if (ctx.head || p.title == null) { p.titles++; p.title ??= squeeze(inner(n)); } return; }
    if (name === 'base' && a.href) { p.base ??= a.href; return; }
    if (name === 'link') { const rel = (a.rel || '').toLowerCase().split(/\s+/); if (rel.includes('canonical')) p.canonicals.push({ href: a.href || '', line }); if (rel.includes('alternate') && a.hreflang) p.hreflang.push({ lang: a.hreflang.trim(), href: a.href || '' }); if (rel.includes('stylesheet') && !rel.includes('alternate')) p.styles.push({ href: a.href || '', head: ctx.head, media: a.media || '', line }); return; }
    if (['main', 'article', 'nav', 'header', 'footer', 'time', 'section', 'aside'].includes(name)) p.parts[name] = (p.parts[name] || 0) + 1;
    if (a.role === 'main') p.parts.main = (p.parts.main || 0) + 1;
    if (name === 'time') p.times.push({ when: a.datetime || squeeze(inner(n)), text: squeeze(inner(n)) });
    if (name === 'img') { p.images.push({ src: a.src || a['data-src'] || '', alt: a.alt ?? null, line, hidden: ctx.hidden || unseen(a) }); for (const s of (a.srcset || '').split(',')) if (s.trim()) p.sources.push(s.trim().split(/\s+/)[0]); return; }
    if (['source', 'video', 'audio', 'embed'].includes(name)) { if (a.src) p.sources.push(a.src); for (const s of (a.srcset || '').split(',')) if (s.trim()) p.sources.push(s.trim().split(/\s+/)[0]); }
    if (name === 'iframe') { p.frames.push({ src: a.src || '', line }); return; }
    if (name === 'form') p.forms.push({ action: a.action || '', method: (a.method || 'get').toLowerCase() });
    if (name === 'input') { if ((a.type || '').toLowerCase() === 'password') p.password = true; return; }
    if (name === 'br') { cur += ' '; return; }
    if ((name === 'a' || name === 'area') && a.href != null) p.links.push({ href: a.href.trim(), text: labelOf(n).slice(0, 200), in: ctx.in, rel: (a.rel || '').toLowerCase(), line });
    if (SKIP.has(name)) return;
    const c = { ...ctx, hidden: ctx.hidden || unseen(a) };
    if (['header', 'footer', 'nav', 'aside'].includes(name) && !(ctx.in === 'nav')) c.in = ctx.main && hasMain && name !== 'nav' ? ctx.in : name; if (name === 'main' || a.role === 'main') { c.in = 'main'; c.main = true; } else if (!hasMain) c.main = !['header', 'footer', 'nav'].includes(c.in);
    if (name === 'address') c.addr = true;
    if (!BLOCK.has(name)) { (n.childNodes || []).forEach((x) => walk(x, c)); if (name === 'td' || name === 'th') cur += ' | '; else if (['button', 'label', 'select'].includes(name)) cur += ' '; return; }
    flush(); const before = at, level = /^h[1-6]$/.test(name) ? Number(name[1]) : 0; at = { tag: ['div', 'section', 'article', 'main', 'header', 'footer', 'nav', 'aside', 'body'].includes(name) && before && ['li', 'dd', 'td'].includes(before.tag) ? before.tag : name, in: c.in, main: c.main, level, hidden: c.hidden, addr: c.addr, line };
    const size = p.blocks.length; (n.childNodes || []).forEach((x) => walk(x, c)); if (name === 'tr') cur = cur.replace(/\s*\|\s*$/, ''); flush();
    if (level && p.blocks.length === size) { const label = labelOf(n); p.blocks.push({ t: label, tag: name, level, in: c.in, main: c.main, ...(c.hidden && { hidden: true }), line, ...(label ? {} : { empty: true }) }); }
    at = before;
  };
  (head?.childNodes || []).forEach((n) => walk(n, { head: true, in: 'head', main: false, hidden: false })); cur = ''; at = null;
  walk({ nodeName: 'body', attrs: body.attrs || [], childNodes: body.childNodes }, { head: false, in: 'body', main: !hasMain, hidden: false });
  return p;
}
