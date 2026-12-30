// Checks on the finished files of a build (WB-0901 to WB-0904). What needs a real browser is measured on the screen of step 6.
import { contrastFaults, coloursOf } from './look.mjs';
import { markers } from './textchecks.mjs';

const attr = (tag, n) => { const m = new RegExp(`\\s${n}="([^"]*)"`).exec(tag); return m ? m[1].replace(/&amp;/g, '&') : null; };
const text = (h) => h.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

export function resolvePath(from, href) {
  const u = new URL(href, `https://x.example${from}`);
  return u.host === 'x.example' ? decodeURIComponent(u.pathname) : null;
}
export function checkSite(files, look, domain) {
  const out = [], add = (level, page, message) => out.push({ level, page, message });
  const pages = [...files.keys()].filter((f) => f.endsWith('index.html')), addr = (f) => `/${f.replace(/index\.html$/, '')}`, links = new Map(pages.map((p) => [addr(p), 0]));
  const get = (f) => String(files.get(f));
  for (const f of [...pages, '404.html']) {
    const h = get(f), at = f === '404.html' ? '/404.html' : addr(f), tags = h.match(/<[a-z][^>]*>/gi) || [], ids = new Set();
    for (const t of tags) { const id = attr(t, 'id'); if (id) { if (ids.has(id)) add('error', at, `The mark "${id}" is used twice.`); ids.add(id); } }
    for (const t of tags) {
      const name = /^<([a-z0-9]+)/i.exec(t)[1].toLowerCase();
      for (const a of ['href', 'src', 'action']) {
        const v = attr(t, a); if (v == null || /^(https?:|mailto:|tel:|data:)/.test(v)) { if (v && /^http:/.test(v)) add('error', at, `An address without https: ${v}`); continue; }
        const p = resolvePath(at, v); if (p == null) continue;
        const file = p.endsWith('/') ? `${p.slice(1)}index.html` : p.slice(1);
        if (!files.has(file)) add('error', at, `Broken link: ${v}`);
        const hash = v.split('#')[1]; if (hash && p.replace(/index\.html$/, '') === at && !ids.has(hash)) add('error', at, `The link #${hash} leads nowhere.`);
        if (name === 'a' && links.has(p) && p !== at) links.set(p, links.get(p) + 1);
      }
      for (const part of (attr(t, 'srcset') || '').split(',').map((x) => x.trim().split(' ')[0]).filter(Boolean)) if (!files.has(resolvePath(at, part).slice(1))) add('error', at, `Missing picture: ${part}`);
      if (name === 'img' && attr(t, 'alt') == null) add('error', at, `A picture has no description: ${attr(t, 'src')}`);
      if (name === 'img' && !(attr(t, 'width') && attr(t, 'height'))) add('error', at, `A picture has no size: ${attr(t, 'src')}`);
      if (['input', 'select', 'textarea'].includes(name) && attr(t, 'type') !== 'hidden' && !h.includes(`for="${attr(t, 'id')}"`)) add('error', at, `The field ${attr(t, 'name')} has no label.`);
      if (name === 'script' && attr(t, 'src') && !/\sdefer/.test(t)) add('error', at, 'A script would hold up the page.');
      if (/\sstyle="/.test(t)) add('error', at, 'A style inside the page would be blocked by the security header.');
    }
    const heads = [...h.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/g)].map((m) => [Number(m[1]), text(m[2])]);
    if (heads.filter((x) => x[0] === 1).length !== 1) add('error', at, 'There must be exactly one main heading.');
    heads.forEach(([n, t], i) => { if (!t) add('error', at, 'There is an empty heading.'); if (i && n > heads[i - 1][0] + 1) add('error', at, `The heading “${t}” skips a level.`); });
    for (const m of h.matchAll(/<a [^>]*>([\s\S]*?)<\/a>/g)) { const t = text(m[1]) || (/alt="([^"]+)"/.exec(m[1]) || [])[1]; if (!t) add('error', at, 'A link has no text.'); else if (/^(click here|here|read more|more|learn more|this|link|details)$/i.test(t)) add('error', at, `The link text “${t}” does not say where it leads.`); }
    for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) try { JSON.parse(m[1]); } catch { add('error', at, 'The data for search engines cannot be read.'); }
    for (const need of ['<main', '<nav', '<header', '<footer', 'lang="', 'name="viewport"']) if (!h.includes(need)) add('error', at, `The page part ${need.replace(/[<"=]/g, '')} is missing.`);
    if (f !== '404.html') { if (/name="robots"[^>]*noindex/.test(h)) add('error', at, 'The page tells search engines to stay away.'); if (!h.includes(`<link rel="canonical" href="https://${domain || 'example.invalid'}${at}"`)) add('error', at, 'The page does not name its own address.'); }
    if (h.length > 500 * 1024) add('error', at, 'The page is over 500 KB.');
  }
  for (const [p, n] of links) if (p !== '/' && !n) add('error', p, 'No page links to this page.');
  for (const [n, b] of files) if (/^pictures\//.test(n) && b.length > 200 * 1024) add('error', n, 'This picture is over 200 KB.');
  for (const c of contrastFaults(coloursOf(look))) add('error', 'colours', `Too little contrast: ${c}`);
  const map = get('sitemap.xml'); for (const p of links.keys()) if (!map.includes(`${p}</loc>`)) add('error', p, 'The page is not in the sitemap.');
  return out;
}
export const openMarkers = (files) => { const out = []; for (const [f, h] of files) if (f.endsWith('.html')) for (const m of String(h).matchAll(/<mark class="confirm">\[to confirm: ([^\]]*)\]<\/mark>/g)) out.push({ page: `/${f.replace(/index\.html$/, '')}`, what: m[1] }); return out; };
export const markersIn = (content) => content.pages.flatMap((p) => p.sections.flatMap((s) => [s.heading, ...s.text, ...s.items.flatMap((i) => Object.values(i))].flatMap((t) => markers(t || '')).map((m) => ({ page: p.address, section: s.id, marker: m }))));
