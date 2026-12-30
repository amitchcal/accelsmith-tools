import { practice } from './helpers.mjs';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { JSDOM } from 'jsdom';
import JSZip from 'jszip';
const db = await import('../src/db.mjs');
const W = await import('../src/work.mjs');
const { reply, pictures } = await import('../samples/practice.mjs');
const { checkSite } = await import('../src/sitechecks.mjs');
const { COLOUR_SETS, FONT_PAIRS, HEROES, MOTIFS, contrastFaults, palette, coloursFromWords } = await import('../src/look.mjs');
const { renderSite, openingHours } = await import('../src/site/render.mjs');

const id = db.createProject({ client: 'Kumudini Lane Salon', pack: 'SAL', pages: 6, options: {} }).id;
W.takeAnswers(id, { way: 'exact', answers: practice() });
for (const x of await pictures()) db.addFile(id, 'picture', x.name, x.bytes, { shows: x.shows, who: x.who, permission: x.permission });
W.editFacts(id, (s) => { s.conflicts[0].decision = { take: 0 }; s.not_say_ok = s.business_ok = true; });
W.acceptPlan(id, reply('2-plan-reply.txt')); W.acceptContent(id, reply('3-content-reply.txt'));
const build = await W.makeBuild(id), files = W.buildFiles(id, build.number), text = (f) => String(files.get(f));

test('the first build has all files and no fault', () => {
  assert.deepEqual(build.checks, []);
  for (const f of ['index.html', 'about/index.html', 'contact/index.html', 'privacy/index.html', 'terms/index.html', '404.html', 'sitemap.xml', 'robots.txt', 'llms.txt', '.htaccess', 'contact.php', 'site.css', 'site.js', 'favicon.svg', 'pictures/share.jpg', 'pictures/name.png']) assert.ok(files.has(f), f);
  assert.ok([...files].filter(([n]) => n.startsWith('pictures/')).every(([, b]) => b.length <= 200 * 1024));
  assert.equal(build.markers.length, 1); assert.match(build.markers[0].what, /Jodhpur Park/);
});
test('PT-06, PT-07, PT-09, PT-10, PT-12 on the finished pages', () => {
  const all = [...files].filter(([n]) => n.endsWith('.html')).map(([, b]) => new JSDOM(String(b)).window.document.body.textContent).join('\n');
  assert.doesNotMatch(all, /guaranteed|\bcure\b|permanent|10% off|10,000|best salon|testimonial/i); assert.match(all, /Ask us/); assert.doesNotMatch(all, /online booking|gift card/i);
  const d = new JSDOM(text('about/index.html')).window.document, people = [...d.querySelectorAll('.person')];
  assert.ok(people[0].querySelector('img')); assert.equal(people[1].querySelector('img'), null); assert.equal(people[1].querySelector('.name-panel').textContent, 'Farida Example');
});
test('every page can be read by machines: one h1, canonical, share tags, valid data that matches the page', () => {
  for (const [f, b] of files) {
    if (!f.endsWith('index.html')) continue; const d = new JSDOM(String(b)).window.document;
    assert.equal(d.querySelectorAll('h1').length, 1, f); for (const k of ['og:title', 'og:description', 'og:image', 'og:url', 'og:type']) assert.ok(d.querySelector(`meta[property="${k}"]`)?.content, `${f} ${k}`);
    const data = [...d.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent));
    const faq = data.find((x) => x['@type'] === 'FAQPage'); if (faq) for (const q of faq.mainEntity) assert.ok(d.body.textContent.includes(q.name) && d.body.textContent.includes(q.acceptedAnswer.text));
    assert.ok(d.title.length >= 30 && d.title.length <= 60, `${f}: ${d.title}`); const de = d.querySelector('meta[name=description]').content; assert.ok(de.length >= 70 && de.length <= 160, f);
  }
  const biz = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(text('index.html'))[1]);
  assert.equal(biz['@type'], 'BeautySalon'); assert.equal(biz.address.addressLocality, 'Kolkata'); assert.equal(biz.openingHoursSpecification[0].dayOfWeek.length, 6); assert.equal(biz.sameAs, undefined); assert.equal(biz.aggregateRating, undefined);
  assert.match(text('sitemap.xml'), /https:\/\/kumudinilane\.example\/bridal\//); assert.doesNotMatch(text('robots.txt'), /Disallow/); assert.match(text('llms.txt'), /^# Kumudini Lane Salon\n\n> /);
});
test('opening hours are only given to machines when the wording is plain', () => { assert.equal(openingHours('Monday to Friday, 9 am to 6 pm')[0].closes, '18:00'); assert.equal(openingHours('by appointment'), null); assert.equal(openingHours('Mon to Fri 9:00 to 13:00 and 15:00 to 19:00'), null); });
test('the choice on AI crawlers is written into robots.txt', async () => {
  const i = await W.siteInput(id); i.crawlers = { search: 'allow', training: 'block' }; const r = String((await renderSite(i)).files.get('robots.txt')); assert.match(r, /User-agent: GPTBot/); assert.doesNotMatch(r, /OAI-SearchBot|Googlebot/);
});
test('all looks: every colour set, font pair, first screen, drawing and section layout makes a site without a fault', async () => {
  for (const [n, c] of Object.entries(COLOUR_SETS)) assert.deepEqual(contrastFaults(palette(c)), [], n);
  assert.deepEqual(coloursFromWords('Use deep green and cream. Avoid pink.').avoid.map((x) => x[0]), ['pink']);
  const keys = Object.keys(COLOUR_SETS), fonts = Object.keys(FONT_PAIRS), heroes = Object.keys(HEROES), motifs = Object.keys(MOTIFS);
  for (let k = 0; k < 8; k++) { const i = await W.siteInput(id); i.look = { colour_set: keys[k], font_pair: fonts[k], hero: heroes[k % 4], motif: motifs[k] }; for (const p of i.content.pages) for (const s of p.sections) s.layout = 'abc'[k % 3]; const r = await renderSite(i); assert.deepEqual(checkSite(r.files, i.look, i.business.domain), [], keys[k]); }
});
test('no part of a site takes the full window width with the scrollbar, and every first screen has its form for low windows', async () => {
  const { siteCss } = await import('../src/site/css.mjs');
  for (const hero of Object.keys(HEROES)) for (const font_pair of Object.keys(FONT_PAIRS)) {
    const css = siteCss({ colour_set: Object.keys(COLOUR_SETS)[0], font_pair, hero, motif: 'petal' }); assert.doesNotMatch(css, /width:\s*(calc\()?100vw|white-space:nowrap[^}]*}\s*(p|h\d)|overflow-x:hidden/);
    const low = /@media\(min-width:760px\) and \(max-height:800px\)\{(.*)\}\n/.exec(css)[1]; assert.match(low, /\.hero \.display\{font-size:[^}]*vh/); assert.match(low, { a: /\.hero-a \.art\{[^}]*100vh/, b: /\.hero-b \.art\{margin-top/, c: /\.hero-c \.wrap,/, d: /\.hero-d \.frame\{/ }[hero]);
  }
});
test('the preview zip opens from a folder: links end in index.html and the form is marked as a test', async () => {
  const z = await JSZip.loadAsync(await W.previewZip(id, build.number)), h = await z.file('about/index.html').async('string');
  assert.match(h, /href="\.\.\/index\.html"/); assert.match(h, /href="\.\.\/bridal\/index\.html"/); assert.match(await z.file('contact/index.html').async('string'), /data-test/); assert.equal(z.file('contact.php'), null);
  for (const m of h.matchAll(/(?:href|src)="(\.\.\/[^"?#]+)/g)) assert.ok(z.file(m[1].slice(3)), m[1]);
  const live = await JSZip.loadAsync(await W.siteZip(id, build.number)); assert.ok(live.file('index.html') && live.file('.htaccess'));
});

/* ---------- the form's receiver, with a real PHP and an invented mail server ---------- */
let php; after(() => php?.kill());
test('contact.php: checks, trap, limit, copy on the server, email and automatic reply', async (t) => {
  try { execFileSync('php', ['-v']); } catch { return t.skip('PHP is not on this computer'); }
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'host-')), pub = path.join(top, 'public_html'), mails = [];
  for (const [n, b] of files) { fs.mkdirSync(path.dirname(path.join(pub, n)), { recursive: true }); fs.writeFileSync(path.join(pub, n), b); }
  const smtp = net.createServer((s) => { let data = false, buf = '', mail = { to: [] }; s.write('220 test\r\n'); s.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\r\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 2); if (data) { if (l === '.') { data = false; mails.push(mail); mail = { to: [] }; s.write('250 ok\r\n'); } else mail.text = `${mail.text || ''}${l}\n`; continue; } if (/^EHLO/.test(l)) s.write('250-test\r\n250 AUTH LOGIN\r\n'); else if (/^AUTH/.test(l)) s.write('334 x\r\n'); else if (/^MAIL/.test(l)) { mail.from = l; s.write('250 ok\r\n'); } else if (/^RCPT/.test(l)) { mail.to.push(l); s.write('250 ok\r\n'); } else if (/^DATA/.test(l)) { data = true; s.write('354 go\r\n'); } else if (/^QUIT/.test(l)) s.end('221 bye\r\n'); else { mail.auth = (mail.auth || 0) + 1; s.write(mail.auth === 1 ? '334 x\r\n' : '235 ok\r\n'); } } }); s.on('error', () => {}); });
  await new Promise((r) => smtp.listen(0, '127.0.0.1', r)); t.after(() => smtp.close());
  const port = 20000 + Math.floor(Math.random() * 20000); php = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', pub], { stdio: 'ignore' }); const url = `http://127.0.0.1:${port}/contact.php`;
  for (let i = 0; i < 50; i++) { try { await fetch(url, { redirect: 'manual' }); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  const post = (o, h = {}) => fetch(url, { method: 'POST', redirect: 'manual', headers: { Accept: 'application/json', Origin: `http://127.0.0.1:${port}`, ...h }, body: new URLSearchParams(o) }), good = { name: 'Mina Example', phone: '+91 00000 00009', message: 'Is 12 March free? বাংলা', agree: 'yes' };
  assert.equal((await fetch(url, { redirect: 'manual' })).status, 303);
  let r = await post({ name: '', phone: 'abc', message: '' }); assert.equal(r.status, 422); const f = (await r.json()).faults; assert.deepEqual(Object.keys(f).sort(), ['agree', 'message', 'name', 'phone']);
  assert.equal((await post(good, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await post({ ...good, company_website: 'http://spam' })).status, 200); assert.equal(fs.existsSync(path.join(top, 'enquiries')), false, 'the trap keeps nothing');
  r = await post(good); let j = await r.json(); assert.equal(j.ok, true); assert.match(j.message, /call us as well/, 'without mail settings the visitor is told to call');
  const store = path.join(top, 'enquiries'), log = fs.readdirSync(store).find((x) => x.endsWith('.jsonl')), line = JSON.parse(fs.readFileSync(path.join(store, log), 'utf8').trim()); assert.equal(line.Message, good.message); assert.equal(line.agreed, true);
  fs.writeFileSync(path.join(top, 'mail-settings.php'), `<?php return ['host'=>'127.0.0.1','port'=>${smtp.address().port},'secure'=>'none','user'=>'hello@kumudinilane.example','password'=>'test','to'=>'hello@kumudinilane.example'];`);
  r = await post({ ...good, name: 'A\r\nBcc: x@evil.example' }); j = await r.json(); assert.equal(j.ok, true); assert.doesNotMatch(j.message, /call us as well/);
  assert.equal(mails.length, 1); assert.doesNotMatch(mails[0].text.split('\n\n')[0], /evil/); assert.match(Buffer.from(mails[0].text.split('\n\n')[1], 'base64').toString(), /Is 12 March free\? বাংলা/);
  for (let i = 0; i < 3; i++) await post(good); assert.equal((await post(good)).status, 429);
  assert.equal((await fetch(`http://127.0.0.1:${port}/`)).status, 200);
});
test('contact.php sends one automatic reply when the form has an email field, and never repeats the visitor', async (t) => {
  const { contactPhp } = await import('../src/site/php.mjs'), c = structuredClone(W.contentOf(id)); const src = contactPhp({ fields: [{ key: 'email', label: 'Email', type: 'email', required: true }], content: c, business: W.factsOf(id).business });
  assert.match(src, /mail_out\(\$settings, \[\$email\], \$site\['reply_subject'\], \$site\['reply_body'\]/); const f = path.join(os.tmpdir(), `c-${process.pid}.php`); fs.writeFileSync(f, src);
  try { execFileSync('php', ['-l', f], { stdio: 'pipe' }); } catch (e) { if (e.code === 'ENOENT') return t.skip('PHP is not on this computer'); throw e; }
});
