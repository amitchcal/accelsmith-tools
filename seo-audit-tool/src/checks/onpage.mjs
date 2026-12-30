// Titles, descriptions, headings, links, and the technical signals in the page code.
import { fail, pass, quote, report, skip, warn } from './view.mjs';

const len = (t) => [...String(t)].length, code = (p, line) => (line ? ` (line ${line} of the code)` : '');
const VAGUE = new Set(['click here', 'here', 'read more', 'more', 'learn more', 'this', 'link', 'details']);
const groups = (pages, get) => { const m = new Map(); for (const p of pages) { const k = (get(p) || '').toLowerCase(); if (k) m.set(k, [...(m.get(k) || []), p]); } return [...m.values()].filter((l) => l.length > 1); };
const known = (type, x) => { try { return new Intl.DisplayNames(['en'], { type, fallback: 'none' }).of(x) !== undefined; } catch { return false; } };
const goodLang = (l) => { if (/^x-default$/i.test(l)) return true; const m = /^([a-z]{2,3})(?:-([a-z]{4}))?(?:-([a-z]{2}))?$/i.exec(l); return !!m && known('language', m[1].toLowerCase()) && (!m[3] || (!/^(uk|eu)$/i.test(m[3]) && known('region', m[3].toUpperCase()))); };

export default {
  'SEO-ONPAGE-TITLE-MISSING': (s) => report(s.ix.filter((p) => !p.title).map((p) => fail('high', p.path, p.title == null ? 'The page code has no title tag' : 'The title tag is empty')), `All ${s.ix.length} public pages have a title`),
  'SEO-ONPAGE-TITLE-DUP': (s) => report(groups(s.ix, (p) => p.title).flatMap((l) => l.map((p) => (l.length >= 5 ? fail : warn)('medium', p.path, `The title ${quote(p.title)} is also used on ${l.filter((x) => x !== p).map((x) => x.path).slice(0, 5).join(', ')}`))), `${s.ix.length} titles compared, each is used once`),
  'SEO-ONPAGE-TITLE-LENGTH': (s) => report(s.ix.filter((p) => p.title && (len(p.title) < 30 || len(p.title) > 60)).map((p) => warn('low', p.path, `The title has ${len(p.title)} characters: ${quote(p.title)}`)), 'All titles have 30 to 60 characters'),
  'SEO-ONPAGE-DESC-MISSING': (s) => report(s.ix.filter((p) => !p.description).map((p) => warn('low', p.path, 'The page code has no description')), `All ${s.ix.length} public pages have a description`),
  'SEO-ONPAGE-DESC-DUP': (s) => report(groups(s.ix, (p) => p.description).flatMap((l) => l.map((p) => warn('low', p.path, `The description ${quote(p.description, 80)} is also used on ${l.filter((x) => x !== p).map((x) => x.path).slice(0, 5).join(', ')}`))), 'No two pages share a description'),
  'SEO-ONPAGE-DESC-LENGTH': (s) => report(s.ix.filter((p) => p.description && (len(p.description) < 70 || len(p.description) > 160)).map((p) => warn('low', p.path, `The description has ${len(p.description)} characters: ${quote(p.description)}`)), 'All descriptions have 70 to 160 characters'),
  'SEO-ONPAGE-HEADINGS'(s) {
    const out = []; for (const p of s.pages) {
      const h = p.blocks.filter((b) => b.level && !b.hidden), ones = h.filter((b) => b.level === 1); if (!ones.length) out.push(fail('low', p.path, 'The page has no main heading (h1)'));
      if (ones.length > 1) out.push(warn('low', p.path, `The page has ${ones.length} main headings (h1): ${ones.map((b) => quote(b.t, 60)).join(', ')}`));
      h.forEach((b, i) => { if (b.empty) out.push(warn('low', p.path, `An empty heading h${b.level}${code(p, b.line)}`)); if (i && b.level > h[i - 1].level + 1) out.push(warn('low', p.path, `The heading ${quote(b.t, 60)} jumps from h${h[i - 1].level} to h${b.level}`)); });
    } return report(out, 'Each page has one main heading, and no level is skipped');
  },
  'SEO-ONPAGE-ALT'(s) { const n = s.pages.reduce((a, p) => a + p.images.length, 0); return report(s.pages.flatMap((p) => p.images.filter((i) => i.alt == null).map((i) => warn('low', p.path, `The picture ${quote(i.src.split('/').pop() || 'without address', 80)} has no alt attribute${code(p, i.line)}`))), n ? `${n} pictures, all with an alt attribute` : 'The pages hold no pictures'); },
  'SEO-ONPAGE-INTERNAL-LINKS'(s) {
    const out = []; for (const p of s.pages) {
      const to = s.inlinks.get(p.path) || []; if (!p.isHome && to.length === 1) out.push(warn('low', p.path, `Only one link on the site leads here, from ${to[0].from}`));
      const bad = p.links.filter((l) => VAGUE.has(l.text.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim())); if (bad.length) out.push(warn('low', p.path, `Link text that does not name its destination: ${[...new Set(bad.map((l) => quote(l.text)))].join(', ')}${code(p, bad[0].line)}`));
      const none = p.links.filter((l) => !l.text); if (none.length > 5) out.push(warn('low', p.path, `${none.length} links have no text and no label, the first one${code(p, none[0].line)}`));
    } return report(out, 'Every page has at least two links to it, and link texts name their destination');
  },
  'SEO-ONPAGE-URLS'(s) {
    const out = []; for (const p of s.pages) { const [path, q = ''] = p.path.split('?'), url = `https://${s.domain}${p.path}`, why = [], keys = [...new URLSearchParams(q).keys()];
      if (/(^|[?&;/])(sid|sessionid|phpsessid|jsessionid)=/i.test(p.path)) out.push(fail('low', p.path, 'The address holds a session number'));
      if (/[A-Z]/.test(path.replace(/%[0-9A-F]{2}/gi, ''))) why.push('capital letters'); if (path.includes('_')) why.push('underscores'); if (url.length > 115) why.push(`${url.length} characters`); if (keys.length >= 3) why.push(`${keys.length} parameters`); if (why.length) out.push(warn('low', p.path, `The address has ${why.join(', ')}: ${p.path.slice(0, 160)}`)); }
    return report(out, 'All addresses are short, in small letters and without session numbers');
  },
  'SEO-ONPAGE-HREFLANG'(s) {
    const with_ = s.pages.filter((p) => p.hreflang.length); if (!with_.length) return skip('The site has no language versions marked with hreflang.'); const out = [];
    for (const p of with_) { for (const h of p.hreflang) { if (!goodLang(h.lang)) out.push(fail('medium', p.path, `${quote(h.lang)} is not a valid language code`)); const q = h.path != null && h.path !== p.path && s.byPath.get(h.path); if (q && !/^x-default$/i.test(h.lang) && !q.hreflang.some((b) => b.path === p.path)) out.push(fail('medium', p.path, `${h.path} is named as the version ${quote(h.lang)}, but does not name this page in return`)); }
      if (!p.hreflang.some((h) => /^x-default$/i.test(h.lang))) out.push(warn('medium', p.path, 'No version is marked x-default')); if (!p.hreflang.some((h) => h.path === p.path)) out.push(warn('medium', p.path, 'The page does not name itself')); }
    return report(out, `${with_.length} pages name their language versions correctly`);
  },
  'SEO-ONPAGE-LANG': (s) => report(s.pages.filter((p) => !p.lang).map((p) => warn('low', p.path, 'The html element has no lang attribute')), `All pages name their language: ${[...new Set(s.pages.map((p) => p.lang))].join(', ')}`),

  /* ---------- technical ---------- */
  'SEO-TECH-CWV'(s) {
    const x = s.model.speed; if (!x) return skip('Speed is measured by hand with test AM-06, or by the app with a free PageSpeed Insights key.'); if (x.error) return skip(`PageSpeed Insights gave no result: ${x.error}`);
    return speed(x.pages);
  },
  'SEO-TECH-MOBILE': (s) => report(s.pages.flatMap((p) => (!p.viewport ? [fail('medium', p.path, 'The page code has no viewport tag')] : !/width\s*=\s*device-width/i.test(p.viewport) ? [fail('medium', p.path, `The viewport tag does not fit the width of the phone: ${quote(p.viewport)}`)] : /user-scalable\s*=\s*(no|0)\b|maximum-scale\s*=\s*(1(\.0*)?|0?\.\d+)\s*(,|;|$)/i.test(p.viewport) ? [warn('medium', p.path, `Zoom is switched off: ${quote(p.viewport)}`)] : [])), 'All pages fit the width of a phone and allow zoom'),
  'SEO-TECH-HTTPS'(s) {
    const out = [], h = s.model.http; if (s.model.place.origin.startsWith('http:')) out.push(fail('high', s.home, `The site is served without https: ${s.model.place.origin}`)); else if (h) { if (h.status == null && !h.final?.startsWith('https:')) { if (!/refuses|does not answer|No answer/.test(h.error || '')) return skip(`The address with http could not be tested. ${h.error || ''}`.trim()); } else if (!h.final.startsWith('https:')) out.push(fail('high', s.home, `${h.asked} opens without moving on to https`)); }
    return report(out, h?.status == null ? 'The pages are served over https, and http is closed' : `${h.asked} leads to ${h.final}`, { home: s.home });
  },
  'SEO-TECH-MIXED': (s) => (s.live && s.model.place.origin.startsWith('http:') ? skip('The site itself is served over http.') : report(s.pages.flatMap((p) => p.insecure.map((u) => fail('medium', p.path, `Loads a file without https: ${u.slice(0, 160)}`))), 'All scripts, styles, pictures and frames load over https')),
  'SEO-TECH-HSTS': (s) => (s.model.home.hsts ? pass(`The home page sends “Strict-Transport-Security: ${s.model.home.hsts}”`, s.home) : report([warn('low', s.home, 'The home page sends no Strict-Transport-Security header')], '')),
  'SEO-TECH-RENDER-BLOCKING': (s) => report(s.pages.flatMap((p) => { const sc = p.scripts.filter((x) => x.head && x.src && x.wait), st = p.styles.filter((x) => x.head && !/^\s*print\s*$/i.test(x.media)); return [...sc.map((x) => warn('low', p.path, `The script ${quote(x.src, 100)} in the head holds up the page${code(p, x.line)}`)), ...(st.length > 3 ? [warn('low', p.path, `${st.length} stylesheets in the head: ${st.map((x) => x.href.split('/').pop()).slice(0, 6).join(', ')}`)] : [])]; }), 'No script in the head holds up a page, and there are at most three stylesheets'),
  'SEO-TECH-PAGE-WEIGHT': (s) => report(s.pages.filter((p) => p.bytes > 500 * 1024).map((p) => warn('low', p.path, `The HTML of the page is ${p.cut ? 'more than ' : ''}${Math.round(p.bytes / 1024)} KB`)), `The largest page has ${Math.max(0, ...s.pages.map((p) => Math.ceil(p.bytes / 1024)))} KB of HTML`),
};

/** pages = [{ page, lcp (seconds), inp, cls, lab }]. The same scale is used for the figures of PageSpeed Insights and for those typed in by hand. The worse page counts. */
export function speed(pages) {
  const G = { lcp: [2.5, 4, 's', 'LCP'], inp: [200, 500, ' ms', 'INP'], cls: [0.1, 0.25, '', 'CLS'] }, out = [], ok = [];
  for (const p of pages) {
    const f = Object.entries(G).filter(([k]) => p[k] != null); if (f.length) for (const [k, [good, poor, u, n]] of f) { if (p[k] > poor) out.push(fail('medium', p.page, `${n} is ${p[k]}${u}, good is ${good}${u} or less`)); else if (p[k] > good) out.push(warn('medium', p.page, `${n} is ${p[k]}${u}, good is ${good}${u} or less`)); else ok.push(`${n} ${p[k]}${u} on ${p.page}`); } else if (p.lab != null) { if (p.lab < 50) out.push(warn('low', p.page, `Laboratory figure: performance ${p.lab} of 100. There are no visitor data yet`)); else ok.push(`Laboratory figure ${p.lab} of 100 on ${p.page}. There are no visitor data yet`); }
  }
  return !out.length && !ok.length ? skip('No figures were entered.') : report(out, ok.join('; '));
}
