// Reads a website politely: robots.txt first, then the sitemaps, the pages, the links, and a few single questions to the server.
import { decode, readHtml, countWords } from './html.mjs';
import { decide, groupFor, parseRobots } from './robots.mjs';
import { parseSitemap } from './sitemap.mjs';
import { Place } from './place.mjs';
import { BROWSER, token } from '../net/fetch.mjs';

export const LINK_TESTS = 200, MADE_UP = '/this-page-does-not-exist-7f3a9/';
const FILE = /\.(pdf|jpe?g|png|gif|webp|avif|svg|ico|zip|rar|7z|gz|mp[34]|m4[av]|mov|avi|webm|docx?|xlsx?|pptx?|csv|txt|xml|json|css|js|woff2?|ttf|apk|exe|dmg|ics|vcf|php\d?~)$/i;
const ACTS = /(^|[/?&=_-])(log-?out|sign-?out|unsubscribe|delete|remove|add[-_]to[-_](cart|wishlist)|add-to-cart=|cancel|confirm|approve|vote|like=|action=)/i; // opening such an address could change something
const HUMAN = /just a moment\.\.\.|attention required|verify (that )?you are (a )?human|are you a (robot|human)|checking your browser|complete the security check|enable javascript and cookies to continue|unusual traffic/i;
const utf = (b) => b.toString('utf8').replace(/^\uFEFF/, '');

/**
 * request = audit_request. reader = Reader or ZipReader. limit = pages. tell = progress. save = keeps a page.
 * Returns the model: everything about the site that is not one page.
 */
export async function crawl({ request, reader, zip = false, limit = 50, probes = [], tell = () => {}, save = () => {} }) {
  const live = request.environment === 'live', preview = !live, m = { state: 'done', message: null, notes: [], robots: null, sitemaps: [], llms: null, status: {}, left_out: [], closed: 0, untested: 0, soft404: null, slash: [], http: null, probes: [], home: null, zip, pages_read: 0, requests: 0, page_limit: limit };
  const place = new Place(zip ? `https://${request.live_domain}/` : request.address, request.live_domain, preview), pages = new Map(), queue = [], known = new Set();
  const leave = (path, why) => { if (m.left_out.length < 300 && !m.left_out.some((x) => x.path === path)) m.left_out.push({ path, why }); };
  const fail = (why) => { m.state = 'failed'; m.message = why; return finish(); };
  const finish = () => { m.pages_read = [...pages.values()].filter((p) => p.kind === 'page').length; m.requests = reader.count; m.place = { origin: place.origin, folder: place.folder, live: place.live, preview }; m.robots_text = m.robots?.text ?? null; return m; };
  let robots = parseRobots('');
  const free = (path) => decide(robots, token(), path).allowed;
  const step = (s) => ({ status: s.status, from: place.path(s.from) ?? s.from, to: place.path(s.to) ?? s.to, secure: /^https:/.test(s.to) });
  const note = (path, r) => { m.status[path] = { status: r.status, steps: r.steps.map(step), final: place.path(r.final) ?? r.final, outside: place.path(r.final) == null, ...(r.error && { error: r.error }) }; return m.status[path]; };
  /** A redirect inside the site is followed only where robots.txt allows it; one that leaves the site is not followed. */
  const allow = (url) => { const p = place.path(url); return p != null && free(p); };

  try {
    /* ---------- robots.txt ---------- */
    const readRobots = async () => {
      let r = await reader.get(place.url('/robots.txt'));
      if (live && !zip && r.status == null && !r.refused && place.origin.startsWith('https:')) { const h = await reader.get(place.url('/robots.txt').replace('https:', 'http:')); if (h.status != null) { place.set(place.url('/').replace('https:', 'http:')); m.notes.push(`https does not work here (${r.error}) The site was read over http.`); r = h; } }
      m.robots = { status: r.status, error: r.error || null, text: r.status === 200 && !/^\s*<(!doctype|html)/i.test(utf(r.body).slice(0, 200)) ? utf(r.body).slice(0, 512 * 1024) : null }; robots = parseRobots(m.robots.text || ''); return r;
    };
    let r = await readRobots();
    if (r.status == null) return fail(r.refused || r.unknown ? r.error : `The site does not answer. ${r.error}`);
    if (r.status >= 500) return fail(`robots.txt answers with an error (${r.status}). By the rules for crawlers, that means: stay out. So no page was read.`);
    if (!free('/')) return fail(`robots.txt closes the home page to this app (${token()}). Only the checks of robots.txt could be made.`);
    reader.gap = Math.max(reader.gap || 0, reader.gap ? Math.min(10, groupFor(robots, token()).delay) * 1000 : 0);

    /* ---------- home page: it decides which form of the address is the right one ---------- */
    tell({ state: 'reading', now: '/' });
    let home = await reader.get(place.url('/'), { body: 'text' });
    if (home.status == null) return fail(`The home page does not answer. ${home.error}`);
    if (live && place.path(home.final) != null && new URL(home.final).origin !== place.origin) { place.set(new URL('/', home.final).href); await readRobots(); if (!free('/')) return fail(`robots.txt closes the home page to this app (${token()}). Only the checks of robots.txt could be made.`); } else if (place.path(home.final) == null) {
      if (preview) return fail(`The address of the preview leads to another site: ${new URL(home.final).host}.`);
      const old = place.live; place.set(new URL('/', home.final).href); place.live = place.host; m.notes.push(`${old} leads to ${place.live}. That site was read.`); await readRobots(); if (!free('/')) return fail(`robots.txt closes the home page to this app (${token()}). Only the checks of robots.txt could be made.`);
    }
    if ([401, 402, 403, 406, 451].includes(home.status)) return fail(`The site turned us away (answer ${home.status}).`);
    if (home.status >= 400) return fail(`The home page answers with an error (${home.status}).`);
    m.home = { status: home.status, hsts: home.headers['strict-transport-security'] || null, robots: String(home.headers['x-robots-tag'] || '') || null, final: home.final, type: home.headers['content-type'] || '' };

    /* ---------- sitemaps ---------- */
    const seenMaps = new Set(), readMap = async (url, named, line) => {
      const path = place.path(url); if (seenMaps.has(url) || m.sitemaps.length >= 20) return; seenMaps.add(url);
      if (path == null) { m.sitemaps.push({ url, path: null, named, line, status: null, ok: false, error: 'It lies on another website and was not opened.', count: 0, urls: [] }); return; }
      const x = await reader.get(place.url(path), { body: true }), s = x.status === 200 ? parseSitemap(x.body) : { ok: false, error: x.error || `It answers with ${x.status}.`, urls: [], maps: [] };
      const page = x.status === 200 && !s.ok && /^\s*<(!doctype html|html)/i.test(utf(x.body.subarray(0, 300))); // a normal page instead of a file: nothing is there
      if (!named && (x.status !== 200 || page)) return; m.sitemaps.push({ url, path, named, line, status: x.status, ok: s.ok, error: s.error || null, root: s.root, count: s.urls.length, urls: s.urls.slice(0, 5000) });
      for (const k of s.maps.slice(0, 20)) await readMap(k, 'index', null);
    };
    for (const s of robots.sitemaps) { let u; try { u = new URL(s.url, place.url('/')).href; } catch { u = s.url; } await readMap(u, true, s.line); }
    if (!m.sitemaps.some((s) => s.ok)) await readMap(place.url('/sitemap.xml'), false, null);
    const listed = [...new Set(m.sitemaps.flatMap((s) => s.urls).map((u) => place.path(u)).filter((p) => p != null))];

    /* ---------- llms.txt ---------- */
    r = await reader.get(place.url('/llms.txt')); m.llms = { status: r.status, text: r.status === 200 && !/^\s*<(!doctype|html)/i.test(utf(r.body.subarray(0, 300))) ? utf(r.body).slice(0, 100000) : null };

    /* ---------- pages ---------- */
    const add = (path, from) => { if (known.has(path)) return; known.add(path); if (!free(path)) { m.closed++; leave(path, 'robots.txt closes it to this app'); return; } if (ACTS.test(path)) { leave(path, 'opening it could change something on the site'); return; } queue.push({ path, from }); };
    const store = (r, path) => {
      const final = place.path(r.final) ?? path, type = String(r.headers['content-type'] || ''), html = /html/i.test(type) || (!type && /<html|<!doctype/i.test(r.body.subarray(0, 500).toString()));
      if (!html || pages.has(final)) return; const source = decode(r.body, type), d = readHtml(source), url = place.url(final), text = d.blocks.filter((b) => !b.hidden).map((b) => b.t).join(' '), words = countWords(text), base = (() => { try { return new URL(d.base || '', url).href; } catch { return url; } })();
      const abs = (h) => { try { return new URL(h, base).href; } catch { return null; } }, to = (h) => { const u = abs(h); return u == null ? { bad: true } : place.path(u) != null ? { path: place.path(u.replace(/#.*$/, '')) } : { url: u }; };
      const p = { path: final, status: r.status, bytes: r.bytes, cut: !!r.cut, kind: 'page', header_robots: String(r.headers['x-robots-tag'] || '') || null, words, read_at: new Date().toISOString(), ...d };
      p.links = d.links.map((l) => ({ ...l, ...(/^(mailto|tel|sms|javascript|whatsapp|data):/i.test(l.href) ? { other: true } : l.href.startsWith('#') ? { path: final, same: true } : to(l.href)) }));
      p.canonicals = d.canonicals.map((c) => ({ ...c, ...to(c.href), full: abs(c.href) })); p.hreflang = d.hreflang.map((h) => ({ ...h, ...to(h.href) }));
      p.insecure = [...new Set([...d.scripts.map((x) => x.src), ...d.styles.map((x) => x.href), ...d.images.map((x) => x.src), ...d.sources, ...d.frames.map((x) => x.src)].filter((h) => /^http:\/\//i.test(h || '') || (/^http:\/\//i.test(d.base || '') && h && !/^[a-z]+:/i.test(h))))].slice(0, 50);
      if (r.headers['cf-mitigated'] === 'challenge' || (words < 150 && HUMAN.test(`${d.title} ${text}`))) p.kind = 'human'; else if (d.password && words < 300) p.kind = 'signin'; else if (r.status !== 200) p.kind = 'error';
      if (p.kind === 'human' || p.kind === 'signin') { Object.assign(p, { blocks: [], links: [], images: [], jsonld: [], comments: [] }); leave(final, p.kind === 'human' ? 'it asks to prove that a person is there' : 'it is a sign-in page'); }
      p.source = p.kind === 'page' ? source : '';
      pages.set(final, p); save(p, pages.size); return p;
    };
    const follow = (p) => { if (p?.kind === 'page') for (const l of p.links) if (l.path && !l.same) add(l.path, p.path); };
    known.add('/'); m.home.path = place.path(home.final) ?? '/'; if (m.home.path === '/') m.status['/'] = { status: home.status, steps: [], final: '/', outside: false }; else { note('/', home); known.add(m.home.path); m.status[m.home.path] = { status: home.status, steps: [], final: m.home.path, outside: false }; } const first = store(home, '/');
    if (first?.kind === 'human') return fail('The site turned us away: it asks to prove that a person is there.');
    if (first?.kind === 'signin') return fail('The home page is a sign-in page. There is nothing public to read.');
    if (!first) return fail('The home page is not a web page.');
    follow(first); let fed = false, asked = 0, count = 1; const later = [];
    for (;;) {
      if (!queue.length) { if (fed) break; fed = true; listed.forEach((p) => add(p, 'sitemap')); continue; }
      const { path } = queue.shift(); if (FILE.test(path.split('?')[0])) { later.push(path); continue; }
      if (count >= limit || asked >= limit * 2 + 50) { later.push(path); continue; }
      asked++; tell({ state: 'reading', now: path, pages: count });
      const x = await reader.get(place.url(path), { body: 'text', allow }), s = note(path, x);
      if (x.left) { if (s.outside) leave(path, `it leads to another site: ${new URL(x.final).host}`); else leave(path, 'it leads to a page that robots.txt closes to this app'); if (!s.outside) known.add(s.final); continue; }
      if (x.status == null) continue;
      if (s.final !== path) { known.add(s.final); if (!m.status[s.final]) m.status[s.final] = { status: x.status, steps: [], final: s.final, outside: false }; }
      if (pages.has(s.final)) continue; const p = store(x, path); if (p?.kind === 'page') { count++; tell({ state: 'reading', now: path, pages: count }); follow(p); }
    }

    /* ---------- links beyond the limit, and files: status only ---------- */
    m.beyond = later.filter((p) => !FILE.test(p.split('?')[0])).length;
    for (const [i, path] of later.entries()) { if (i >= LINK_TESTS) { m.untested++; continue; } if (i % 5 === 0) tell({ state: 'reading', now: `links, ${i + 1} of ${Math.min(later.length, LINK_TESTS)}`, pages: count }); note(path, await reader.get(place.url(path), { body: false, allow })); }

    /* ---------- single questions ---------- */
    tell({ state: 'reading', now: 'error page, address forms', pages: count });
    r = await reader.get(place.url(MADE_UP), { body: false, allow }); m.soft404 = { path: MADE_UP, status: r.status, error: r.error || null, final: place.path(r.final) };
    for (const p of [...pages.values()].filter((x) => x.kind === 'page' && x.path !== '/' && !/[?.]/.test(x.path)).slice(0, 3)) {
      const twin = p.path.endsWith('/') ? p.path.slice(0, -1) : `${p.path}/`, s = m.status[twin] || (free(twin) ? await reader.get(place.url(twin), { body: false, allow }) : null); if (s) m.slash.push({ path: p.path, twin, status: s.status, moves: s.steps.length > 0 });
    }
    if (live && !zip) {
      const h = place.url('/').replace('https:', 'http:'); r = await reader.get(h, { body: false, allow: (u) => place.path(u) != null }); m.http = { asked: h, status: r.status, final: r.final, steps: r.steps.map(step), error: r.error || null };
      if (probes.length) { const ask = async (agent) => { const x = await reader.get(place.url('/'), { agent, probe: true, allow }); return { status: x.status, bytes: x.bytes, error: x.error || null }; }; tell({ state: 'reading', now: 'do AI crawlers get in?', pages: count }); m.browser = await ask(BROWSER); for (const n of probes) if (decide(robots, n, '/').allowed) m.probes.push({ name: n, ...(await ask(`Mozilla/5.0 (compatible; ${n}/1.0)`)) }); }
    }
  } catch (e) { if (!e.stop) throw e; m.state = pages.size ? 'partial' : 'failed'; m.message = e.message; }
  return finish();
}
