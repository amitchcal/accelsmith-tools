// Reading a site: what may be opened, robots.txt, redirects, limits, zip files.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import JSZip from 'jszip';
await import('./helpers.mjs');
const { web, files, html } = await import('./web.mjs'), { Reader, LIMITS, check, isBuilderPreview } = await import('../src/net/fetch.mjs'), { isPublic } = await import('../src/net/address.mjs');
const { crawl } = await import('../src/read/crawl.mjs'), { openZip, ZipReader } = await import('../src/read/zip.mjs'), { parseRobots, decide } = await import('../src/read/robots.mjs'), { parseSitemap } = await import('../src/read/sitemap.mjs');
const S = await import('../samples/practice.mjs'), open = []; after(() => Promise.all(open.map((w) => w.stop())));
const up = async (sites, o) => { const w = await web(sites, o); open.push(w); return w; };
const live = (domain, more = {}) => S.practiceRequest({ environment: 'live', address: `https://${domain}/`, live_domain: domain, ...more });
const read = async (request, o = {}) => { const pages = [], reader = new Reader({ gap: 0, home: request.address, stopped: o.stopped }); const model = await crawl({ request, reader, save: (p) => pages.push(p), ...o }); return { model, pages }; };

test('private, local and special network addresses are recognised, also IPv4 inside IPv6', () => {
  for (const ip of ['127.0.0.1', '10.0.0.5', '172.16.9.9', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255', '::1', '::', 'fe80::1', 'fd00:ec2::254', '::ffff:127.0.0.1', '::ffff:a9fe:a9fe', '64:ff9b::7f00:1', '2002:7f00:1::', '2001:db8::1', '::127.0.0.1', 'not an address']) assert.equal(isPublic(ip), false, ip);
  for (const ip of ['8.8.8.8', '93.184.216.34', '172.32.0.1', '2606:4700::1111', '::ffff:8.8.8.8']) assert.equal(isPublic(ip), true, ip);
});
test('refused: this computer, cloud metadata, other ports, other protocols, a public name that points inside', async () => {
  await up({ 'inside.example': { ip: '10.0.0.7' }, 'mixed.example': { ip: ['93.184.216.34', '127.0.0.1'] }, 'fine.example': {} });
  for (const u of ['http://127.0.0.1/', 'http://127.0.0.1', 'http://169.254.169.254', 'http://[::1]/', 'http://localhost/', 'http://2130706433/', 'http://0x7f.1/', 'http://printer.local/', 'http://router/', 'https://inside.example/', 'https://mixed.example/', 'http://fine.example:8080/', 'ftp://fine.example/', 'file:///etc/passwd', 'https://user:pass@fine.example/']) await assert.rejects(check(u), (e) => e.refused === true, u);
  assert.equal((await check('https://fine.example/')).ip, '93.184.216.34'); await assert.rejects(check('https://nowhere.example/'), /not found/);
});
test('a public address that redirects to a private one is refused, and nothing is asked there', async () => {
  const w = await up({ 'trap.example': { handle: (q, r) => { r.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data/' }); r.end(); } } }); const r = await new Reader({ gap: 0 }).get('https://trap.example/'); assert.equal(r.status, null); assert.equal(r.refused, true); assert.equal(w.seen.length, 1);
});
test('the address is looked up again for each request, and the connection goes to the checked one', async () => {
  let n = 0; const w = await up({ 'moving.example': { ip: () => (n++ ? ['127.0.0.1'] : ['93.184.216.34']), handle: (q, r) => { r.writeHead(301, { Location: '/two' }); r.end(); } } }); const r = await new Reader({ gap: 0 }).get('https://moving.example/one'); assert.equal(r.refused, true); assert.equal(w.seen.length, 1);
});
test('the preview of the Website Builder on this computer is the one exception, and only its own folder', async () => {
  const s = 'a'.repeat(48), t = 'b'.repeat(48), home = `http://localhost:4310/v/${s}/`; assert.equal(isBuilderPreview(home), true); for (const u of ['http://localhost:4310/', 'http://localhost:4310/settings', 'http://localhost:4320/v/' + s + '/', `https://localhost:4310/v/${s}/`, `http://192.168.1.4:4310/v/${s}/`, 'http://localhost:4310/v/short/']) assert.equal(isBuilderPreview(u), false, u);
  assert.equal((await check(`${home}about/`, home)).ip, '127.0.0.1'); for (const u of [`http://localhost:4310/v/${t}/`, 'http://localhost:4310/settings', `http://localhost:4310/v/${s}/../../settings`]) await assert.rejects(check(u, home), (e) => e.refused, u); await assert.rejects(check(home), (e) => e.refused, 'without the preview as the start');
});
test('robots.txt: own group before "*", longest path, Allow wins a tie, wildcards', () => {
  const r = parseRobots('User-agent: *\nDisallow: /private\nAllow: /private/open\nDisallow: /*.pdf$\n\nUser-agent: Googlebot\nUser-agent: Bingbot\nDisallow: /a\nAllow: /a\n\nSitemap: https://x.example/map.xml # here\nUser-agent: gptbot\nDisallow: /');
  const ok = (a, p) => decide(r, a, p).allowed; assert.equal(ok('Other', '/private/x'), false); assert.equal(ok('Other', '/private/open/1'), true); assert.equal(ok('Other', '/x/list.pdf'), false); assert.equal(ok('Other', '/x/list.pdf?1'), true); assert.equal(ok('Googlebot', '/private'), true); assert.equal(ok('Googlebot', '/a'), true); assert.equal(ok('GPTBot', '/'), false); assert.equal(r.sitemaps[0].url, 'https://x.example/map.xml');
});
test('sitemap: broken XML, wrong root, packed file', () => {
  const good = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://a.example/?a=1&amp;b=2</loc></url></urlset>'; assert.deepEqual(parseSitemap(Buffer.from(good)).urls, ['https://a.example/?a=1&b=2']); assert.equal(parseSitemap(zlib.gzipSync(good)).ok, true); assert.equal(parseSitemap(Buffer.from('<urlset><url></urlset>')).ok, false); assert.match(parseSitemap(Buffer.from('<rss></rss>')).error, /<rss>/);
});
test('the practice site is read from its zip: four pages, error page, forms with and without slash', async () => {
  const request = S.practiceRequest(), pages = []; const m = await crawl({ request, reader: new ZipReader(await openZip(await S.practiceZip()), request.live_domain), zip: true, save: (p) => pages.push(p) });
  assert.equal(m.state, 'done'); assert.deepEqual(pages.filter((p) => p.kind === 'page').map((p) => p.path), ['/', '/about/', '/services/', '/prices/']); assert.equal(m.soft404.status, 404); assert.ok(m.slash.every((x) => x.moves)); assert.equal(m.status['/old-offer/'].status, 404); for (const p of pages) if (p.kind === 'page') assert.ok(p.words > 250);
});
test('the practice site is read over the web: polite name, GET only, www and no www are one site, the last part of an address does not count', async () => {
  const f = S.practiceFiles(); f.set('index.html', f.get('index.html').replace('href="/prices/"', 'href="https://practice.example/prices/#top"')); const w = await up({ 'practice.example': { handle: (q, r) => { r.writeHead(301, { Location: `https://www.practice.example${q.url}` }); r.end(); } }, 'www.practice.example': files(f, { headers: { 'Strict-Transport-Security': 'max-age=1' } }) });
  const { model, pages } = await read(live('practice.example'), { probes: ['GPTBot', 'OAI-SearchBot'] }); assert.equal(model.state, 'done'); assert.equal(model.pages_read, 4); assert.equal(model.home.hsts, 'max-age=1'); assert.equal(model.http.final, 'https://www.practice.example/'); assert.ok(w.seen.every((x) => x.method === 'GET')); assert.match(w.seen[0].agent, /^AccelSmithSiteCheck\/1\.0 \(website check; /); assert.equal(w.seen.find((x) => x.host.startsWith('www')).path, '/robots.txt', 'robots.txt first'); assert.deepEqual(model.probes.map((x) => x.name), ['GPTBot'], 'a crawler that robots.txt keeps out is not imitated'); assert.equal(pages.filter((p) => p.kind === 'page').length, 4);
});
test('robots.txt that closes pages, or the home page, to this app', async () => {
  const f = S.practiceFiles(true); f.set('robots.txt', 'User-agent: AccelSmithSiteCheck\nDisallow: /prices/'); let w = await up({ 'a.example': files(f) }), x = await read(live('a.example')); assert.equal(x.model.pages_read, 3); assert.equal(x.model.closed, 1); assert.ok(!w.seen.some((s) => s.path === '/prices/')); assert.match(x.model.left_out[0].why, /robots\.txt/);
  f.set('robots.txt', 'User-agent: *\nDisallow: /'); w = await up({ 'a.example': files(f) }); x = await read(live('a.example')); assert.equal(x.model.state, 'failed'); assert.match(x.model.message, /closes the home page/); assert.deepEqual([...new Set(w.seen.map((s) => s.path))], ['/robots.txt']);
});
test('page limit, status only beyond it, links that act are never opened, files are not pages', async () => {
  const f = new Map([['index.html', html('Home of the many pages', `${Array.from({ length: 12 }, (_, i) => `<a href="/p${i}/">Page ${i}</a>`).join('')}<a href="/logout">Log out</a><a href="/shop/?add-to-cart=5">Buy</a><a href="/list.pdf">List</a>`)], ['robots.txt', ''], ...Array.from({ length: 12 }, (_, i) => [`p${i}/index.html`, html(`Page ${i}`, 'Text')])]);
  const w = await up({ 'many.example': files(f) }), { model } = await read(live('many.example'), { limit: 5 }); assert.equal(model.pages_read, 5); assert.equal(model.beyond, 8); assert.equal(model.status['/p11/'].status, 200); assert.equal(model.status['/list.pdf'].status, 404); assert.ok(!w.seen.some((s) => /logout|add-to-cart/.test(s.path))); assert.equal(model.left_out.length, 2);
});
test('too large, too slow, broken off, packed bomb: each ends with a plain word and the reading goes on', async () => {
  const old = { ...LIMITS }; LIMITS.bytes = 50000; LIMITS.ms = 400; const home = html('Home of the hard pages', ['big', 'slow', 'cut', 'bomb', 'fine'].map((x) => `<a href="/${x}">${x}</a>`).join(''));
  await up({ 'hard.example': { handle: (q, r) => { const ok = (b, h = {}) => { r.writeHead(200, { 'Content-Type': 'text/html', ...h }); r.end(b); }; if (q.url === '/robots.txt') { r.writeHead(404); return r.end(); } if (q.url === '/') return ok(home); if (q.url === '/big') return ok(html('Big', 'x '.repeat(100000))); if (q.url === '/slow') return; if (q.url === '/cut') { r.writeHead(200, { 'Content-Type': 'text/html', 'Content-Length': 999999 }); r.write('<title>Half'); return setTimeout(() => r.destroy(), 20); } if (q.url === '/bomb') return ok(zlib.gzipSync(Buffer.alloc(5e6, 97)), { 'Content-Encoding': 'gzip' }); if (q.url === '/fine') return ok(html('Fine', 'ok')); r.writeHead(404); r.end(); } } });
  const { model, pages } = await read(live('hard.example')); Object.assign(LIMITS, old); const by = Object.fromEntries(pages.map((p) => [p.path, p])); assert.equal(by['/big'].cut, true); assert.equal(by['/big'].bytes, 50000); assert.equal(by['/bomb'].cut, true); assert.match(model.status['/slow'].error, /No answer within/); assert.ok(by['/fine']); assert.equal(model.state, 'done');
});
test('"too many requests": it waits and slows down, and stops after five in a row with a partial result', async () => {
  const f = S.practiceFiles(true); let n = 0; await up({ 'busy.example': files(f, { first: (q, r) => { if (q.url === '/about/' && n++ < 2) { r.writeHead(429, { 'Retry-After': '1' }); r.end(); return true; } return false; } }) }); let x = await read(live('busy.example')); assert.equal(x.model.state, 'done'); assert.equal(x.model.pages_read, 4);
  await up({ 'busy.example': files(f, { first: (q, r) => { if (q.url === '/about/') { r.writeHead(503); r.end(); return true; } return false; } }) }); x = await read(live('busy.example')); assert.equal(x.model.state, 'partial'); assert.match(x.model.message, /five times in a row/); assert.equal(x.model.pages_read, 1);
});
test('one request a second', async () => { const w = await up({ 'slow.example': files(S.practiceFiles(true)) }, { gap: 120 }), pages = []; await crawl({ request: live('slow.example'), reader: new Reader({ gap: 120 }), save: (p) => pages.push(p) }); LIMITS.gap = 0; for (let i = 1; i < w.seen.length; i++) assert.ok(w.seen[i].at - w.seen[i - 1].at >= 115, `${w.seen[i].at - w.seen[i - 1].at} ms`); });
test('stopped by the owner: what was read is kept', async () => { await up({ 's.example': files(S.practiceFiles(true)) }); let stop = false; const { model } = await read(live('s.example'), { stopped: () => stop, tell: (t) => { if (t.pages === 2) stop = true; } }); assert.equal(model.state, 'partial'); assert.equal(model.pages_read, 2); assert.match(model.message, /Stopped by you/); });
test('turned away: 403, a human check, a sign-in page, an error of robots.txt, no answer, https that does not work', async () => {
  const one = (h) => ({ handle: h }), page = (b, s = 200) => (q, r) => { if (q.url === '/robots.txt') { r.writeHead(404); return r.end(); } r.writeHead(s, { 'Content-Type': 'text/html' }); r.end(b); };
  await up({ 'a.example': one(page('no', 403)), 'b.example': one(page('<title>Just a moment...</title>Checking your browser')), 'c.example': one(page('<title>Sign in</title><form><input type="password"></form>')), 'd.example': one((q, r) => { r.writeHead(500); r.end(); }), 'e.example': { ...files(S.practiceFiles(true), { plain: true }), noTls: true } });
  const m = async (d) => (await read(live(d))).model; assert.match((await m('a.example')).message, /turned us away \(answer 403\)/); assert.match((await m('b.example')).message, /prove that a person/); assert.match((await m('c.example')).message, /sign-in page/); assert.match((await m('d.example')).message, /robots\.txt answers with an error/); assert.match((await m('gone.example')).message, /not found/); const e = await m('e.example'); assert.equal(e.state, 'done'); assert.match(e.place.origin, /^http:/); assert.match(e.notes[0], /https does not work/);
});
test('zip files: paths that leave the folder, links, too many files, too large, no index.html', async () => {
  const make = async (fn) => { const z = new JSZip(); fn(z); return z.generateAsync({ type: 'nodebuffer', platform: 'UNIX', compression: 'DEFLATE' }); };
  await assert.rejects(openZip(Buffer.from('nothing')), /not a zip/); await assert.rejects(openZip(await make((z) => z.file('a.txt', 'x'))), /no index\.html/); await assert.rejects(openZip(await make((z) => { z.file('index.html', 'x'); z.file('../../evil.txt', 'x'); })), /leaves its folder/); await assert.rejects(openZip(await make((z) => { z.file('index.html', 'x'); z.file('link', '/etc/passwd', { unixPermissions: 0o120777 }); })), /link to another place/);
  await assert.rejects(openZip(await make((z) => { for (let i = 0; i < 30; i++) z.file(`f${i}`, 'x'); }), { files: 20, bytes: 1e6 }), /more than 20 files/); await assert.rejects(openZip(await make((z) => { z.file('index.html', 'x'); z.file('big', Buffer.alloc(3e6)); }), { files: 20, bytes: 1048576 }), /larger than 1 MB/); assert.ok((await openZip(await make((z) => z.file('my-site/index.html', 'hello')))).has('index.html'), 'one folder around everything is taken off');
  const r = new ZipReader(new Map([['index.html', Buffer.from('x')], ['about/index.html', Buffer.from('y')], ['.htaccess', Buffer.from('z')]]), 'z.example'); assert.equal((await r.get('https://z.example/about')).final, 'https://z.example/about/'); assert.equal((await r.get('https://z.example/.htaccess')).status, 404); assert.equal((await r.get('https://z.example/%2e%2e/x')).status, 404);
});
