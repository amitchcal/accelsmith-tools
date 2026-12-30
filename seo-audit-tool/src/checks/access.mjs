// AI assistants: may their crawlers in, does the text stand in the page itself, is the business described so that it can be repeated correctly, how old is it.
import { fail, has, isLocal, isOrg, isPerson, merged, pass, plain, quote, report, skip, typesOf, warn } from './view.mjs';
import { newest, visibleDate } from './dates.mjs';

const POOR = ['contact', 'legal', 'utility'];
const bots = (s, purposes, choice, bad) => {
  const r = s.model.robots; if (!r || r.status == null) return skip('robots.txt could not be read, because the site did not answer.'); if (r.status >= 500) return skip(`robots.txt answers ${r.status}, so it is not known what it allows.`);
  const l = s.crawlers.filter((c) => purposes.includes(c.purpose)), shut = l.map((c) => [c, s.may(c.name)]).filter(([, d]) => !d.allowed), names = (x) => x.map(([c]) => `${c.name} (${c.company})`).join(', ');
  const by = [...new Set(shut.map(([, d]) => d.rule?.line).filter(Boolean))]; if (shut.length) return report([bad(shut, `Kept out by ${by.length === 1 ? `line ${by[0]}` : `the lines ${by.join(', ')}`} of robots.txt: ${names(shut)}`)], '', { site: true });
  return pass(`robots.txt lets all ${l.length} of these crawlers in${choice === 'block' ? '. You chose “block”, so robots.txt does not say yet what you want' : ''}`, '/robots.txt');
};

export default {
  'GEO-ACCESS-AI-SEARCH-BOTS'(s) { const c = s.request.ai_crawlers?.search || 'allow'; return bots(s, ['search', 'user'], c, (l, d) => (c === 'block' ? warn('info', '/robots.txt', `${d}. This is your own choice`) : fail('high', '/robots.txt', d))); },
  'GEO-ACCESS-AI-TRAINING-BOTS'(s) { const c = s.request.ai_crawlers?.training || 'allow'; return bots(s, ['training', 'control'], c, (l, d) => warn('info', '/robots.txt', `${d}${c === 'block' ? '. This is your own choice' : ''}`)); },
  'GEO-ACCESS-FIREWALL'(s) {
    const b = s.model.browser, l = s.model.probes || []; if (!b || b.status == null || b.status >= 400) return skip('The home page could not be opened with the name of a normal browser, so there is nothing to compare with.'); if (!l.length) return skip('robots.txt lets none of the tested crawlers in, so there was nothing to test.');
    const bad = l.filter((x) => x.status == null || x.status >= 400 || x.bytes < b.bytes / 2); return report(bad.map((x) => fail('high', s.home, x.status == null ? `${x.name} gets no answer, a browser gets the page` : x.status >= 400 ? `${x.name} is answered with ${x.status}, a browser with ${b.status}` : `${x.name} gets ${Math.round(x.bytes / 1024)} KB, a browser ${Math.round(b.bytes / 1024)} KB`)), `The home page opens under the names ${l.map((x) => x.name).join(', ')}`, { confidence: 'medium' });
  },
  'GEO-ACCESS-LLMSTXT'(s) {
    const t = s.model.llms?.text; if (t == null) return report([warn('info', '/llms.txt', 'There is no llms.txt')], '', { site: true }); const l = t.replace(/^\uFEFF/, '').split(/\r?\n/).map((x) => x.trim()), out = [], links = [...t.matchAll(/^\s*[-*]\s*\[([^\]]+)\]\(([^)\s]+)\)(:\s*\S.*)?\s*$/gm)];
    if (!/^#\s+\S/.test(l.find(Boolean) || '')) out.push('the first line is not “# Name”'); if (!l.some((x) => /^>\s*\S/.test(x))) out.push('there is no summary line that begins with “>”'); if (!l.some((x) => /^##\s+\S/.test(x))) out.push('there is no section heading that begins with “##”'); if (!links.length) out.push('there is no link in the form “- [title](address): note”');
    for (const [, name, href] of links) { const p = s.toPath(href), x = p != null && s.status[p]; if (x && (x.status == null || x.status >= 400)) out.push(`the link ${quote(name)} leads to ${p}, which ${x.status ? `answers ${x.status}` : 'does not answer'}`); }
    return report(out.map((d) => warn('low', '/llms.txt', d[0].toUpperCase() + d.slice(1))), `llms.txt has a name, a summary and ${links.length} links`, { site: true });
  },
  'GEO-ACCESS-NOJS': (s) => report(s.pages.flatMap((p) => (p.shell && p.words < 80 ? [fail('high', p.path, `The page source holds only an empty container (id “${p.shell}”) and ${p.words} words`)] : p.words < 80 && p.scripts.length >= 3 ? [fail('high', p.path, `The page source has only ${p.words} words, but ${p.scripts.length} scripts`)] : p.words < 100 && !POOR.includes(p.type) ? [warn('medium', p.path, `The page source has only ${p.words} words`)] : [])), 'The text of every page stands in its source, without scripts'),
  'GEO-HTML-SEMANTIC'(s) { const l = s.pages.filter((p) => !p.parts.main && !p.parts.article); return l.length > s.pages.length / 2 ? report(l.map((p) => warn('low', p.path, 'The page code has no main and no article element')), '') : pass(`${s.pages.length - l.length} of ${s.pages.length} pages mark their main part`); },
  'GEO-CITE-TRUST-PAGES'(s) {
    const near = (p, re) => re.test(p.path.split('?')[0]), titled = (p, re) => re.test(p.title || '') || p.h1.some((h) => re.test(h)), linked = Object.entries(s.status).filter(([, x]) => x.status === 200).map(([p]) => p);
    const find = (path, word) => s.pages.find((p) => !p.isHome && (near(p, path) || titled(p, word)))?.path || linked.find((p) => path.test(p)); const a = find(/\/about(-us|-me)?(\.\w+)?\/?$|\/(our-story|who-we-are)(\.\w+)?\/?$/i, /\babout\b/i), c = find(/\/contact(-us|-me)?(\.\w+)?\/?$/i, /\bcontact\b/i), miss = [!a && 'About', !c && 'Contact'].filter(Boolean);
    return miss.length ? report([fail('medium', s.home, `There is no ${miss.join(' page and no ')} page among the ${s.pages.length} pages read`)], '', { site: true }) : pass(`About: ${a}. Contact: ${c}`, a);
  },
  'GEO-ENTITY-ORG-SCHEMA'(s) {
    const l = merged(s.nodes.filter((x) => isOrg(x.node) || isPerson(x.node))).filter((x) => !(x.parent && isPerson(x.node))); if (!l.length) return report([fail('medium', s.home, s.pages.some((p) => p.jsonld.some((b) => b.error)) ? 'No page carries data about the business that can be read' : 'No page carries data about the business (Organization, Person or a local business type)')], '', { site: true });
    const miss = (x) => [['url', 'the address of the site'], ...(isPerson(x.node) && !isOrg(x.node) ? [] : [['logo', 'a logo']]), ['description', 'a description']].filter(([k]) => !has(x.node, k)).map(([, t]) => t), [x, m] = l.map((n) => [n, miss(n)]).sort((a, b) => a[1].length - b[1].length)[0];
    return m.length ? report([warn('medium', x.page, `${typesOf(x.node)[0]} ${quote(x.node.name || '', 60)} is described without ${m.join(', ')}`)], '', { site: true }) : pass(`${typesOf(x.node)[0]} ${quote(x.node.name || '', 60)} with address of the site, logo and description`, x.page);
  },
  'GEO-ENTITY-NAME'(s) {
    const base = merged(s.nodes.filter((x) => isLocal(x.node) || isOrg(x.node))).find((x) => !x.parent)?.node.name, name = s.name || (typeof base === 'string' ? base : ''), key = plain(name); if (key.length < 4) return skip('The name of the business is not known, or is too short to compare.');
    const forms = new Map(), add = (t, page, where) => { const x = String(t).trim(); if (plain(x) !== key) return; if (!forms.has(x)) forms.set(x, { page, where }); }, letters = [...name.normalize('NFKC').replace(/[^\p{L}\p{N}\p{M}]/gu, '')].map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), re = new RegExp(`(?<![\\p{L}\\p{N}@/._-])${letters.join('[\\s\\p{P}]{0,2}')}(?![\\p{L}\\p{N}]|\\.\\w|@)`, 'giu');
    for (const p of s.pages) { for (const t of (p.title || '').split(/\s[|–—·-]\s|\s*\|\s*/)) add(t, p.path, 'title'); if (p.share['og:site_name']) add(p.share['og:site_name'], p.path, 'share tag'); for (const b of p.blocks) if (b.in === 'footer' && !b.hidden) for (const m of b.t.matchAll(re)) add(m[0], p.path, 'footer'); }
    for (const x of s.nodes) if ((isOrg(x.node) || isLocal(x.node)) && typeof x.node.name === 'string') add(x.node.name, x.page, 'structured data'); const l = [...forms]; if (!l.length) return skip(`The name ${quote(name)} was not found in titles, share tags, footer or structured data.`);
    return report(l.length > 1 ? l.map(([t, w]) => warn('low', w.page, `Written ${quote(t)} (${w.where})`)) : [], `The name is written ${quote(l[0][0])} everywhere`);
  },
  'GEO-ENTITY-SAMEAS'(s) {
    const l = s.nodes.flatMap((x) => (isOrg(x.node) || isPerson(x.node) || isLocal(x.node) ? [].concat(x.node.sameAs || []).map((u) => [u, x.page]) : [])).filter(([u]) => /^https?:\/\/[^/]+/.test(u) && s.toPath(u) == null);
    return l.length ? pass(`${new Set(l.map(([u]) => u)).size} profiles are linked, for example ${l[0][0]}`, l[0][1]) : report([fail('medium', s.home, 'The data about the business link to no other profile (sameAs)')], '', { site: true });
  },
  'GEO-FRESH-DATES'(s) {
    const l = s.pages.filter((p) => ['article', 'prices'].includes(p.type)); if (!l.length) return skip('There are no articles and no price page.'); const no = l.filter((p) => !visibleDate(p) && !s.nodes.some((x) => x.page === p.path && has(x.node, 'dateModified')));
    return no.length / l.length > 0.3 ? report(no.map((p) => warn('low', p.path, 'The page shows no date')), '') : pass(`${l.length - no.length} of ${l.length} article and price pages show a date`, l[0].path);
  },
  'GEO-FRESH-STALE'(s) {
    const l = s.pages.map((p) => [p, newest(p, s)]).filter(([, d]) => d); if (!l.length) return skip('No page says when it was published or updated.'); const limit = new Date(s.today); limit.setUTCFullYear(limit.getUTCFullYear() - 2);
    return report(l.filter(([, d]) => d.date < limit).map(([p, d]) => warn('low', p.path, `The newest date on the page is more than two years old: ${quote(d.text)}`)), `${l.length} pages name a date, none is older than two years`);
  },
};
