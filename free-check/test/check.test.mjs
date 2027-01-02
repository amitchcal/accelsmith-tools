import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { counts, fill, inspect, message, most, result, source, withSource } from '../src/check.mjs';
import { build, colours, contrast } from '../src/build.mjs';

process.env.FREE_CHECK_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'free-check-'));
const store = await import('../src/store.mjs');
const { handle } = await import('../server.mjs');
const all = store.offers(), brands = store.brands();
const get = (id) => structuredClone(all.find((o) => o.id === id));
const pick = (offer, choose) => Object.fromEntries(offer.questions.map((q) => [q.id, q.type === 'number' ? q.max : choose(q)]));
const best = (q) => q.answers.findIndex((a) => (a.points || 0) === most(q)), worst = (q) => q.answers.findIndex((a) => !a.points && !a.stop);

test('all nine ready checks are complete, in two versions', () => {
  assert.equal(all.length, 9);
  assert.deepEqual([...new Set(all.map((o) => o.version))].sort(), ['products', 'services']);
  for (const o of all) { const s = inspect(o, brands[o.brand]); assert.deepEqual(s.wrong, [], o.id); assert.ok(o.launch.word && o.launch.first && o.launch.second && o.launch.emails.length, o.id); assert.ok(o.fit, o.id); }
});
test('the score runs from 0 to 100 and the weakest answers come first', () => {
  for (const o of all.filter((x) => x.kind === 'score')) {
    assert.equal(result(o, pick(o, (q) => (counts(o, q) ? best(q) : 0))).score, 100, o.id);
    const low = result(o, pick(o, (q) => (counts(o, q) ? Math.max(0, worst(q)) : 0)));
    assert.ok(low.score <= 5, `${o.id} ${low.score}`);
    assert.equal(low.weak.length, 3);
    assert.ok(low.weak.every((w) => w.q.fix && w.q.why));
  }
  const o = get('ai-answers'), a = pick(o, best); a.q3 = 3; a.q5 = 2;
  assert.deepEqual(result(o, a).weak.map((w) => w.q.id), ['q3', 'q5']);
});
test('every result of every check can be reached', () => {
  for (const o of all.filter((x) => x.kind === 'match')) for (const out of o.outcomes) assert.equal(result(o, pick(o, (q) => Math.max(0, q.answers.findIndex((a) => a.to === out.key && !a.stop)))).outcome.key, out.key, `${o.id} ${out.key}`);
});
test('hours and sizes are added up', () => {
  const r = result(get('repeated-work'), { q1: 2, q2: 3, q3: 1, q4: 0, q5: 1, q6: 4 });
  assert.equal(r.total, 40); assert.equal(r.values.days, '230'); assert.deepEqual(r.weak.map((w) => w.a.value), [18, 12, 6]);
  assert.match(r.title, /^About 40 hours a week, 230 working days/);
  assert.match(result(get('wall-art-size'), { q1: 0, q2: 72, q3: 0, q4: 0 }).title, /48 to 54 inches/);
  assert.match(result(get('wall-art-size'), { q1: 3, q2: 100, q3: 0, q4: 0 }).title, /60 to 75 inches/);
});
test('some answers end without an offer', () => {
  assert.equal(result(get('dog-training'), { q1: 1, q2: 1, q3: 1, q4: 0, q5: 1 }).stops.length, 1);
  assert.equal(result(get('dpdp-coaching'), pick(get('dpdp-coaching'), (q) => (q.info ? 2 : 0))).stops.length, 1);
});
test('the answer about the trade or the role changes the next step', () => {
  const o = get('qovanta-website');
  assert.match(result(o, { ...pick(o, () => 0), q1: 4 }).next.link, /wellness/);
  assert.match(result(o, { ...pick(o, () => 0), q1: 8 }).next.link, /industry-demos/);
  assert.match(result(get('ai-at-work'), { ...pick(get('ai-at-work'), () => 0), q1: 1 }).next.title, /Project management/);
});
test('Qovanta shows no price, and the affiliate check says who earns', () => {
  const { fit, launch, ...page } = get('qovanta-website');
  assert.doesNotMatch(JSON.stringify(page.next) + JSON.stringify(launch), /₹|\$|Rs/);
  assert.match(get('dog-training').next.disclosure, /earns a commission/);
  const o = get('dog-training'); delete o.next.disclosure; assert.match(inspect(o, brands.affilyvault).wrong.join(), /commission/);
});
test('where a visitor came from is kept short and harmless', () => {
  assert.equal(source('?from=dana'), 'dana'); assert.equal(source('?x=1&ref=a-b_1'), 'a-b_1'); assert.equal(source('?from=<script>'), ''); assert.equal(source(`?from=${'a'.repeat(50)}`), '');
  assert.equal(withSource('https://x.example/p?a=1#top', 'dana'), 'https://x.example/p?a=1&ref=dana#top'); assert.equal(withSource('https://x.example/', ''), 'https://x.example/');
  assert.match(message(get('ai-at-work'), result(get('ai-at-work'), pick(get('ai-at-work'), () => 1)), 'dana'), /Came from: dana/);
  assert.equal(fill('{a} {b}', { a: '1' }), '1 {b}');
});
test('a live page is refused while something is missing, a trial page is marked', () => {
  const o = get('ai-answers');
  assert.throws(() => build(o, brands.neo, { live: true }), /email address/);
  const trial = build(o, brands.neo); assert.match(trial, /Trial copy/); assert.match(trial, /noindex/);
  const live = build(get('qovanta-website'), brands.qovanta, { live: true }); assert.doesNotMatch(live, /class="trial"/); assert.doesNotMatch(live, /noindex/);
});
test('your posts and notes never reach the page, and text cannot become code', () => {
  for (const o of all) { const page = build(o, brands[o.brand]); assert.ok(!page.includes(o.launch.first.slice(0, 40)), o.id); assert.ok(!page.includes(o.fit.slice(0, 30)), o.id); assert.doesNotMatch(page, /<(script|link|img|iframe)[^>]+(src|href)=/i); }
  const o = get('ai-answers'); o.title = '</script><script>alert(1)</script>'; const page = build(o, brands.neo);
  assert.equal(page.match(/<script>/g).length, 1);
});
test('colours can be read', () => {
  for (const [id, b] of Object.entries(brands)) { const c = colours(b.colours); for (const [x, y] of [['ground', 'onGround'], ['accentOnGround', 'onAccentOnGround'], ['accent', 'onAccent'], ['paper', 'ink']]) assert.ok(contrast(c[x], c[y]) >= 4.5, `${id} ${x}/${y} ${contrast(c[x], c[y]).toFixed(1)}`); assert.ok(contrast(c.mark, c.paper) >= 3, id); }
  assert.throws(() => colours({ ...brands.neo.colours, ink: 'red;}' }), /Colour/);
});
test('faults in a new check are named', () => {
  const o = get('ai-answers'); o.questions[0].fix = ''; o.questions[1].answers[0].text = ''; o.next.link = 'www.shop.example'; o.bands[0].from = 10;
  const s = inspect(o, brands.neo).wrong.join('\n');
  for (const word of [/Question 1: write why/, /Question 2, answer 1 is empty/, /not a full address/, /start at 0/]) assert.match(s, word);
});
test('the app answers only itself, saves your changes apart, and deletes nothing', async () => {
  const server = http.createServer(handle); await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address(), base = `http://localhost:${port}`;
  const call = (method, url, body, headers = {}) => new Promise((done, fail) => { const req = http.request({ port, host: '127.0.0.1', path: url, method, headers: { host: `localhost:${port}`, origin: base, ...headers } }, (res) => { let t = ''; res.on('data', (d) => { t += d; }); res.on('end', () => done({ status: res.statusCode, text: t })); }); req.on('error', fail); req.end(body && JSON.stringify(body)); });
  try {
    assert.equal((await call('GET', '/all', null, { host: 'evil.example' })).status, 403);
    const o = get('qovanta-website'); o.title = 'Changed?';
    assert.equal((await call('PUT', `/offer/${o.id}`, o, { origin: 'https://evil.example' })).status, 403);
    assert.equal((await call('PUT', '/offer/..%2f..%2fx', { ...o, id: '..%2f..%2fx' })).status, 400);
    assert.equal((await call('PUT', `/offer/${o.id}?new`, o)).status, 409);
    assert.equal((await call('PUT', `/offer/${o.id}`, o)).status, 200);
    assert.match(fs.readFileSync(path.join(store.ROOT, 'offers/qovanta-website.json'), 'utf8'), /look you up/);
    assert.match((await call('GET', `/try/${o.id}`)).text, /Changed\?/);
    const made = await call('POST', `/offer/${o.id}/page`, {}); assert.equal(made.status, 200); assert.ok(fs.existsSync(JSON.parse(made.text).file));
    assert.equal((await call('POST', '/offer/wall-art-size/page', {})).status, 409);
    assert.equal((await call('DELETE', `/offer/${o.id}`)).status, 200);
    assert.ok(!JSON.parse((await call('GET', '/all')).text).offers.some((x) => x.id === o.id));
    assert.equal(fs.readdirSync(path.join(process.env.FREE_CHECK_DATA, 'removed')).length, 1);
  } finally { server.close(); }
});
