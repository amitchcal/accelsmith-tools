// Can search engines reach and list the pages. One function for each check, named after its ID. The test itself stands in audit-checks.json.
import { fail, pass, quote, report, skip, warn } from './view.mjs';

const ENGINES = ['Googlebot', 'Bingbot'], NO_MAP = 'There is no sitemap that can be read, so there is nothing to compare with.';
const cited = (s, d) => (d.rule ? `line ${d.rule.line} of robots.txt: ${quote(`${d.rule.allow ? 'Allow' : 'Disallow'}: ${d.rule.path}`)}` : 'robots.txt');
/** Addresses on the site that were asked for, with where they are linked. */
const targets = (s) => { const out = new Map(); for (const p of s.pages) for (const l of p.links) if (l.path && !l.same) { if (!out.has(l.path)) out.set(l.path, []); out.get(l.path).push({ page: p.path, text: l.text }); } return out; };
const broken = (x) => x && (x.status == null || x.status >= 400) && !x.outside;
const answer = (x) => (x.status == null ? `does not answer (${x.error || 'no reason given'})` : `answers ${x.status}`);

export default {
  'SEO-CRAWL-ROBOTS'(s) {
    const r = s.model.robots; if (!r || r.status == null) return skip('robots.txt could not be read, because the site did not answer.');
    if (r.status >= 500) return report([fail('critical', '/robots.txt', `robots.txt answers ${r.status}`)], '', { site: true });
    const shut = ENGINES.map((n) => [n, s.may(n)]).filter(([, d]) => !d.allowed); if (shut.length) return report(shut.map(([n, d]) => fail('critical', '/robots.txt', `${n} is kept out of the whole site by ${cited(s, d)}`)), '', { site: true });
    const menu = [...new Set((s.homePage?.links || []).filter((l) => l.in === 'nav' && l.path && !l.same).map((l) => l.path))], closed = menu.flatMap((p) => ENGINES.map((n) => [p, n, s.may(n, p)])).filter(([, , d]) => !d.allowed);
    return report(closed.map(([p, n, d]) => fail('high', '/robots.txt', `${n} may not read ${p}, which is in the menu (${cited(s, d)})`)), r.status === 200 ? 'robots.txt lets Googlebot and Bingbot read the site' : `There is no robots.txt (answer ${r.status}). That means everything may be read`, { site: true });
  },
  'SEO-CRAWL-SITEMAP-MISSING'(s) {
    const good = s.model.sitemaps.filter((m) => m.ok); if (!good.length) return report([fail('medium', '/sitemap.xml', s.model.sitemaps.length ? `No usable sitemap: ${s.model.sitemaps.map((m) => `${m.path || m.url}: ${m.error}`).join('; ')}` : 'robots.txt names no sitemap, and /sitemap.xml does not exist')], '', { site: true });
    return good.some((m) => m.named === true || m.named === 'index') ? pass(`Sitemap found and named in robots.txt: ${good[0].path}`, '/robots.txt') : report([warn('low', '/robots.txt', `${good[0].path} exists, but robots.txt has no line “Sitemap:”`)], '', { site: true });
  },
  'SEO-CRAWL-SITEMAP-INVALID'(s) {
    const all = s.model.sitemaps; if (!all.length) return skip('There is no sitemap to check.');
    const bad = all.filter((m) => !m.ok); return report(bad.map((m) => fail(all.some((x) => x.ok) ? 'medium' : 'high', m.path || m.url, m.error)), `${all.length === 1 ? 'The sitemap opens' : `All ${all.length} sitemaps open`} and ${all.length === 1 ? 'is' : 'are'} valid XML with ${all.reduce((n, m) => n + m.count, 0)} addresses`, { site: true });
  },
  'SEO-CRAWL-SITEMAP-COVERAGE'(s) {
    if (!s.sitemapOk) return skip(NO_MAP); const out = [], seen = new Set(), add = (p, d) => { if (!seen.has(p)) { seen.add(p); out.push([p, d]); } };
    for (const path of s.listed) { const x = s.status[path], p = s.byPath.get(path); if (!x) continue; if (x.steps.length) add(path, `Listed in the sitemap, but it leads on to ${x.final}`); else if (broken(x)) add(path, `Listed in the sitemap, but it ${answer(x)}`); else if (p?.noindex) add(path, 'Listed in the sitemap, but marked noindex'); else if (p?.elsewhere) add(path, `Listed in the sitemap, but its canonical tag names ${quote(p.canonicals[0].href)}`); }
    for (const p of s.ix) if (!s.listed.has(p.path)) add(p.path, 'A public page that is not in the sitemap');
    const all = new Set([...s.pages.map((p) => p.path), ...[...s.listed].filter((p) => s.status[p])]).size, big = out.length / Math.max(1, all) >= 0.1;
    return report(out.map(([p, d]) => (big ? fail : warn)('medium', p, d)), `All ${s.ix.length} public pages are in the sitemap, and nothing else is`);
  },
  'SEO-CRAWL-STATUS'(s) {
    const t = targets(s), bad = Object.entries(s.status).filter(([, x]) => x.status >= 400 && !x.outside && x.status !== 429);
    return report(bad.map(([p, x]) => { const from = t.get(p); return (x.status >= 500 || from ? fail('high', p, `Answers ${x.status}${from ? `. It is linked on ${[...new Set(from.map((f) => f.page))].slice(0, 5).join(', ')}` : ''}`) : warn('medium', p, `Answers ${x.status}. It is in the sitemap, but not linked`)); }), `${Object.keys(s.status).length} addresses asked for, none answers with an error`);
  },
  'SEO-CRAWL-BROKEN-LINKS'(s) {
    const out = []; let n = 0; for (const [to, from] of targets(s)) { if (s.status[to]) n++; if (broken(s.status[to]) && s.status[to].status !== 429) for (const f of from) if (!out.some((o) => o.page === f.page && o.to === to)) out.push({ ...fail('high', f.page, `The link ${quote(f.text || 'without text')} leads to ${to}, which ${answer(s.status[to])}`), to }); }
    return report(out, `${n} different addresses on the site are linked, all of them answer${s.model.untested ? `. ${s.model.untested} more were not tested` : ''}`);
  },
  'SEO-CRAWL-REDIRECT-CHAINS'(s) {
    const all = Object.entries(s.status).map(([p, x]) => [p, x.steps]); if (s.model.http) all.push([s.model.http.asked, s.model.http.steps]);
    return report(all.filter(([, st]) => st.length >= 2).map(([p, st]) => (st.length > 2 ? fail : warn)('medium', p.startsWith('/') ? p : s.home, `${p} needs ${st.length} steps: ${st.map((x) => x.to).join(' → ')}`)), 'No address needs more than one step');
  },
  'SEO-CRAWL-TEMP-REDIRECTS'(s) {
    const all = Object.entries(s.status).map(([p, x]) => [p, x.steps]); if (s.model.http) all.push([s.model.http.asked, s.model.http.steps]);
    return report(all.filter(([, st]) => [302, 307].includes(st[0]?.status)).map(([p, st]) => warn('low', p.startsWith('/') ? p : s.home, `${p} leads to ${st[0].to} with the temporary answer ${st[0].status}`)), 'No temporary redirect was met');
  },
  'SEO-CRAWL-LINKS-TO-REDIRECTS'(s) {
    const out = []; for (const [to, from] of targets(s)) if (s.status[to]?.steps.length) for (const f of from) if (!out.some((o) => o.page === f.page && o.to === to)) out.push({ ...warn('low', f.page, `The link ${quote(f.text || 'without text')} goes to ${to}, which leads on to ${s.status[to].final}`), to });
    return report(out, 'All links on the site go straight to their page');
  },
  'SEO-CRAWL-CANONICAL'(s) {
    const out = []; for (const p of s.pages.filter((x) => !x.noindex)) {
      const c = p.canonicals, diff = [...new Set(c.map((x) => x.path ?? x.url ?? x.href))]; if (!c.length) { out.push(warn('medium', p.path, 'The page has no canonical tag')); continue; }
      if (diff.length > 1) { out.push(fail('medium', p.path, `${diff.length} different canonical tags: ${c.map((x) => quote(x.href)).join(', ')}`)); continue; } const k = c[0];
      if (k.path == null) out.push(fail('medium', p.path, k.url ? `The canonical tag names another website: ${quote(k.href)}` : `The canonical tag holds no usable address: ${quote(k.href)}`));
      else if (k.path !== p.path) { const x = s.status[k.path], q = s.byPath.get(k.path); out.push(broken(x) ? fail('medium', p.path, `The canonical tag names ${k.path}, which ${answer(x)}`) : q?.noindex ? fail('medium', p.path, `The canonical tag names ${k.path}, which is marked noindex`) : warn('medium', p.path, `The canonical tag names another page: ${quote(k.href)}`)); } else if (s.live && /^http:/i.test(k.full || '') && s.model.place.origin.startsWith('https:')) out.push(warn('medium', p.path, `The canonical tag names the address without https: ${quote(k.href)}`));
    }
    return report(out, `Each of the ${s.pages.length} pages names its own address`);
  },
  'SEO-CRAWL-NOINDEX'(s) {
    return report(s.pages.filter((p) => p.noindex && !/(^|\/)404(\.html?|\/)?$/.test(p.path)).map((p) => { const n = (s.inlinks.get(p.path) || []).length, what = p.noindexTag ? `The page code says ${quote(p.noindexTag)}` : `The server sends “X-Robots-Tag: ${p.noindexHeader}”`; return s.listed.has(p.path) || n >= 3 ? fail('high', p.path, `${what}, but the page ${s.listed.has(p.path) ? 'is in the sitemap' : `has ${n} links to it`}`) : warn('medium', p.path, what); }), 'No page keeps search engines away');
  },
  'SEO-CRAWL-ORPHANS'(s) {
    if (!s.sitemapOk) return skip(NO_MAP); return report([...s.listed].filter((p) => p !== '/' && p !== s.home && !broken(s.status[p]) && s.status[p] && !s.inlinks.get(s.final(p))?.length).map((p) => warn('medium', p, 'In the sitemap, but no page that was read links to it')), 'Every page in the sitemap is linked from another page');
  },
  'SEO-CRAWL-DUPLICATES'(s) {
    const out = [], runs = new Map(s.ix.map((p) => { const w = p.main.toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu) || [], r = new Set(); for (let i = 0; i + 5 <= w.length; i++) r.add(w.slice(i, i + 5).join(' ')); return [p.path, { r, text: w.join(' ') }]; })), l = s.ix;
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const a = runs.get(l[i].path), b = runs.get(l[j].path); if (!a.r.size || !b.r.size || l[i].path.replace(/\/$/, '') === l[j].path.replace(/\/$/, '')) continue;
      if (a.text === b.text) { out.push(fail('medium', l[j].path, `The main text is the same as on ${l[i].path}`), fail('medium', l[i].path, `The main text is the same as on ${l[j].path}`)); continue; }
      if (Math.min(a.r.size, b.r.size) / Math.max(a.r.size, b.r.size) < 0.85) continue; let n = 0; for (const x of a.r) if (b.r.has(x)) n++; const alike = n / (a.r.size + b.r.size - n);
      if (alike >= 0.85) out.push(warn('medium', l[j].path, `${Math.floor(alike * 100)}% alike with ${l[i].path}`), warn('medium', l[i].path, `${Math.floor(alike * 100)}% alike with ${l[j].path}`));
    }
    for (const x of s.model.slash) if (x.status === 200 && !x.moves) out.push(warn('medium', x.path, `The page opens at two addresses, ${x.path} and ${x.twin}`));
    return report(out, `${l.length} pages compared, no two are nearly the same`);
  },
  'SEO-CRAWL-SOFT404'(s) {
    const m = s.model.soft404, titled = s.pages.filter((p) => /\b404\b|not found/i.test(p.title || '')); if (m?.status === 200) return report([warn('medium', m.path, `The made-up address ${m.path} answers 200, like a real page`), ...titled.map((p) => warn('medium', p.path, `Answers 200, but the title says ${quote(p.title)}`))], '', { site: true });
    if (titled.length) return report(titled.map((p) => warn('medium', p.path, `Answers 200, but the title says ${quote(p.title)}`)), ''); if (!m || m.status == null) return skip(`The made-up address gave no answer. ${m?.error || ''}`.trim());
    return pass(`The made-up address ${m.path} answers ${m.status}, as it should`, m.path);
  },
  'SEO-CRAWL-META-REFRESH': (s) => report(s.pages.filter((p) => p.refresh != null).map((p) => warn('low', p.path, `The page code has a timed refresh: ${quote(p.refresh)}`)), 'No page uses a timed refresh'),
};
