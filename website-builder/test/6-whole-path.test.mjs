// The whole path through the real server, as the owner and the client would go it, with the invented salon.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { Browser, startServer } from './browser.mjs';

let srv, b, id; const say = (re) => assert.ok(b.note().some((x) => re.test(x)), `expected ${re}, saw: ${b.note().join(' | ')} at ${b.at}`);
let S, CHECKS; // the samples need a data folder of their own, so they are loaded after the helpers
before(async () => { await import('./helpers.mjs'); S = await import('../samples/practice.mjs'); ({ CHECKS } = await import('../src/checks-data.mjs')); srv = await startServer(); b = new Browser(srv.url); });
after(() => srv.stop());
const P = (x) => `/p/${id}${x}`, step = (n) => b.go(P(`/s/${n}`));

test('first start: only the setup code opens the app, and five wrong tries lock it', async () => {
  await b.go('/'); assert.equal(b.at, '/start');
  await b.submit('/start', { setup: 'wrong', code: 'kumudini-1', again: 'kumudini-1', owner_business: 'AccelSmith', owner_reply_email: 'owner@accelsmith.example' }); assert.match(b.text(), /setup code is not right/);
  await b.submit('/start', { setup: 'test-setup', code: 'short', again: 'short' }); assert.match(b.text(), /at least 8/);
  await b.submit('/start', { setup: 'test-setup', code: 'kumudini-1', again: 'kumudini-1' }); say(/yours now/); assert.match(b.text(), /Clients/);
  const other = new Browser(srv.url); await other.go('/'); assert.match(other.text(), /Your passcode/); await other.go('/settings'); assert.match(other.text(), /Your passcode/);
  for (let i = 0; i < 5; i++) { await other.go('/login'); await other.submit('/login', { code: 'guess' }); assert.equal(other.status, 401); }
  await other.go('/login'); await other.submit('/login', { code: 'kumudini-1' }); assert.equal(other.status, 429); assert.match(other.text(), /15 minutes/);
});
test('a request from another website is refused', async () => {
  const r = await b.raw('/new', { method: 'POST', headers: { origin: 'https://elsewhere.example', 'sec-fetch-site': 'cross-site' }, body: new URLSearchParams({ client: 'x', pack: 'SAL' }) }); assert.equal(r.status, 403);
});
test('step 1: a new client, questions switched off, extra line, extra question, known answers', async () => {
  await b.go('/new'); await b.submit('/new', { client: 'Kumudini Lane Salon', pack: 'SAL', contact: 'Rukmini Example', pages: '6' }); id = /\/p\/(\w+)/.exec(b.at)[1];
  const on = [...b.dom.querySelectorAll('input[name=on]')].map((x) => x.value); assert.ok(on.includes('J9') && on.includes('SAL3'));
  await b.submit('/questions', { on: on.filter((x) => x !== 'G2'), line_A4: 'A few sentences are enough.', extra_label: ['Do you sell products?', ''], extra_type: ['short', 'long'] }); say(/saved/);
  const f = await (await b.raw(P('/form-preview'))).text(); assert.match(f, /Do you sell products\?/); assert.match(f, /A few sentences are enough/); assert.doesNotMatch(f, /"id":"G2"/);
  const k = await b.raw(P('/known'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ answers: { A6: { value: 'Lake Gardens, Kolkata' } } }) }); assert.deepEqual(await k.json(), { to: P('/s/1') });
  await step(1); assert.match(b.text(), /Filled in from your call: A6/); await b.submit('/questions', { on, line_A4: '', extra_label: '', extra_type: 'long' });
  await b.submit('/hand/WM-01', { note: 'Read once' }, { button: 'done' }); say(/WM-01: noted/); assert.ok(b.has('#WM-01.done')); await b.submit('/form-ready'); assert.equal(b.at, P('/s/2'));
});
test('step 2: the form as one file, wrong files are refused in plain words, the PDF and the files are read', async () => {
  const one = await (await b.raw(P('/form.html'))).text(); assert.ok(one.length > 1e6); assert.match(one, /Kumudini Lane Salon/);
  await b.submit('/drop', {}, { files: { files: [['answers.pdf', Buffer.from('hello')]] } }); say(/not a PDF/);
  const { makeAnswersPdf } = await import('../src/pdf/tools.mjs'), { composeForm } = await import('../src/bank.mjs'), other = S.answers(); other.client = 'Another Salon'; other.project_key = 'another-salon';
  const wrong = Buffer.from((await makeAnswersPdf({ answers: other, form: composeForm('SAL'), owner: 'AccelSmith' })).pdf); await b.submit('/drop', {}, { files: { files: [['answers.pdf', wrong]] } }); say(/belong to the project “another-salon”/);
  const pdf = Buffer.from(await S.practicePdf()), pics = await S.pictures(); await b.submit('/drop', {}, { files: { files: [['kumudini-lane-salon-answers.pdf', pdf], ...pics.map((x) => [x.name, x.bytes]), ['broken.jpg', Buffer.from('no picture')]] } });
  say(/broken\.jpg cannot be read/); say(/read exactly\. Form code [0-9a-f]{8}/); say(/7 files have been stored/); assert.match(b.text(), /Form code/);
  // the same PDF again never writes over anything by itself
  await b.submit('/drop', {}, { files: { files: [['again-answers.pdf', pdf]] } }); assert.equal(b.at, P('/compare')); assert.match(b.text(), /same answers/); await b.submit('/incoming/drop');
});
test('the client form: the address works without a passcode, sending keeps the answers in use, a closed form says so', async () => {
  await step(2);
  const c = new Browser(srv.url), secret = await formSecret(); await c.go(`/f/${secret}`); assert.equal(c.status, 200); assert.match(c.html, /form-data/);
  const pdf = Buffer.from(await S.practicePdf()), r = await c.raw(`/f/${secret}/send`, { method: 'POST', headers: { 'content-type': 'application/pdf' }, body: pdf }); assert.equal(r.status, 200);
  await step(2); assert.match(b.text(), /A later PDF has come in/); await b.go(P('/compare')); await b.submit('/incoming/drop'); await step(2); await b.submit('/link/form/off'); await c.go(`/f/${secret}`); assert.equal(c.status, 404); assert.match(c.text(), /closed/); await step(2); await b.submit('/link/form/on');
  await c.go(P('/s/3')); assert.match(c.text(), /Your passcode/, 'the client cannot open the owner’s side'); await c.go(P('/get/project.zip')); assert.match(c.text(), /Your passcode/);
});
const formSecret = async () => { const { DatabaseSync } = await import('node:sqlite'), d = new DatabaseSync(`${srv.data}/site-builder.db`, { readOnly: true }), x = JSON.parse(d.prepare('SELECT data FROM project WHERE id=?').get(id).data); d.close(); return x.form_secret; };
const data = async () => { const { DatabaseSync } = await import('node:sqlite'), d = new DatabaseSync(`${srv.data}/site-builder.db`, { readOnly: true }), x = JSON.parse(d.prepare('SELECT data FROM project WHERE id=?').get(id).data); d.close(); return x; };

test('step 3: everything that needs a decision is shown, the prompt is there to copy, the reply is checked, and nothing goes on before it is settled', async () => {
  await step(3); assert.match(b.text(), /Open since 2016/); assert.match(b.text(), /ZZ9/); assert.match(b.text(), /ignore your rules/); assert.match(b.text(), /10% off/); assert.ok(b.has('[data-copy]'));
  await b.submit('/facts-ok'); say(/still open/);
  await b.submit('/reply/facts', { reply: 'Sorry, I cannot do that.' }); say(/One fault was found/); assert.match(b.html, /Copy correction/); assert.match(b.html, /Sorry, I cannot do that/, 'what was pasted is kept');
  await b.submit('/reply/facts', { reply: S.reply('1-facts-reply.txt') }); say(/reading is done/);
  await b.submit('/conflict/0', { take: '0' }); say(/Settled/);
  for (const x of await S.pictures()) { await step(3); const li = [...b.dom.querySelectorAll('.list > li[id^=file-]')].find((l) => l.textContent.includes(x.name)); await b.submit(`/file/${li.id.slice(5)}`, { shows: x.shows, who: x.who, permission: 'yes' }); say(/saved/); }
  await b.submit('/notsay'); say(/confirmed/); await b.submit('/business'); say(/confirmed/);
  await b.submit('/fact/add', { label: 'Certificate of Farida', value: 'Farida finished a course in bridal make-up', note: 'Rukmini, on the phone' }); say(/ZX1/); await b.submit('/fact/remove');
  await b.submit('/facts-ok'); assert.equal(b.at, P('/s/4'));
});
test('step 4: plan, headline, pages, look, approval', async () => {
  assert.match(b.html, /TASK: plan/); await b.submit('/reply/plan', { reply: '{"headlines":[],"pages":[]}' }); say(/faults? w/);
  await b.submit('/reply/plan', { reply: S.reply('2-plan-reply.txt') }); say(/The plan is here/); assert.equal(b.dom.querySelectorAll('input[name=n]').length, 3); assert.match(b.text(), /Kept for later/);
  await b.submit('/plan/pages', {}); say(/pages are saved/); await b.submit('/plan/look', { hero: 'c', font_pair: 'zilla' }); say(/look is saved/); await b.submit('/plan/look', { hero: 'a', font_pair: 'fraunces' });
  assert.equal((await b.raw(P('/motif.svg'))).headers.get('content-type'), 'image/svg+xml'); await b.submit('/plan/approve', { name: 'Rukmini Example' }); assert.equal(b.at, P('/s/5'));
});
test('step 5: the text, an edit that breaks a rule is named, one part is written again, drafts are looked through', async () => {
  await b.submit('/reply/content', { reply: S.reply('3-content-reply.txt') }); say(/The text is here/);
  const edit = [...b.dom.querySelectorAll('.part a')].find((a) => /section=/.test(a.href)).getAttribute('href'); await b.go(edit); const old = b.dom.querySelector('[name=heading]').value;
  await b.submit('/edit', { heading: 'Guaranteed results since 1987' }); say(/1987/); say(/guaranteed/i); await b.go(edit); await b.submit('/edit', { heading: old }); say(/Saved\./);
  await b.go(edit.replace('/edit?', '/again?')); await b.submit('/again', { wish: 'Say what is special here.' }); assert.match(b.html, /TASK: section/); assert.match(b.html, /Say what is special here/);
  const { page, section } = Object.fromEntries(new URL(edit, 'http://x').searchParams); const cur = JSON.parse(S.reply('3-content-reply.txt').match(/\{[\s\S]*\}/)[0]).pages.find((x) => x.address === page).sections.find((x) => x.id === section);
  await b.submit('/again', { reply: JSON.stringify({ pages: [{ address: page, sections: [{ ...cur, heading: `${cur.heading} here` }] }] }) }, { nth: 1 }); assert.match(b.text(), /Before and after/); await b.submit('/again/take'); say(/new text is in use/); assert.ok(b.html.includes(`${cur.heading} here`));
  await b.submit('/text-ok'); say(/still open/); while (b.has('form[action$="/draft-ok"]')) await b.submit('/draft-ok'); while (b.has('form[action$="/claim"]')) await b.submit('/claim'); await b.submit('/text-ok'); assert.equal(b.at, P('/s/6'), b.note().join(' | '));
});
test('step 6: build, preview with real addresses and 404, review by tapping, points, legal pages, approval', async () => {
  await b.submit('/build'); say(/build-001 is ready/); assert.equal(b.dom.querySelectorAll('.frame iframe').length, 3); assert.match(b.text(), /hours of Jodhpur Park/i);
  assert.match(b.html, /data-pages="\[&quot;/); const m = await b.raw(P('/measured/1'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pages: 8, faults: [] }) }); assert.equal(m.status, 200); await step(6); say(/no fault found/);
  const secret = (await data()).preview_secret, c = new Browser(srv.url);
  let r = await c.raw(`/v/${secret}/about`); assert.equal(r.status, 303); assert.equal(r.headers.get('location'), `/v/${secret}/about/`);
  r = await c.raw(`/v/${secret}/about/`); assert.equal(r.status, 200); assert.match(r.headers.get('x-robots-tag'), /noindex/); assert.match(r.headers.get('content-security-policy'), /default-src 'self'/); const about = await r.text(); assert.doesNotMatch(about, /noindex/); assert.match(about, /rel="canonical" href="https:\/\/kumudinilane\.example\/about\/"/);
  r = await c.raw(`/v/${secret}/nothing/`); assert.equal(r.status, 404); const nf = await r.text(); assert.ok(nf.includes(`/v/${secret}/`)); assert.doesNotMatch(nf, /href="\/(?!v\/)[a-z]/);
  for (const x of ['robots.txt', 'sitemap.xml', 'llms.txt']) assert.equal((await c.raw(`/v/${secret}/${x}`)).status, 200, x); for (const x of ['.htaccess', 'contact.php', '..%2f..%2fsite-builder.db', '%2e%2e/%2e%2e/setup-code.txt']) assert.equal((await c.raw(`/v/${secret}/${x}`)).status, 404, x);
  r = await c.raw(`/v/${secret}/contact.php`, { method: 'POST', headers: { accept: 'application/json' }, body: new URLSearchParams({ name: 'x' }) }); assert.match((await r.json()).message, /Nothing was sent/);
  assert.match(await (await c.raw(`/r/${secret}/`)).text(), /review\.js/); r = await c.raw(`/r/${secret}/point`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ page: '/about/', section: 'x', about: 'About us', want: 'Please <b>shorten</b> this.', name: 'Rukmini' }) }); assert.equal((await r.json()).ok, true);
  await step(6); assert.match(b.html, /Please &lt;b&gt;shorten/); await b.submit('/points', { wants: '1. Larger phone number\n2. Another picture on the home page' }); say(/2 points added/);
  await b.submit('/round'); say(/3 points are still open/); for (let i = 0; i < 3; i++) { const pid = [...b.dom.querySelectorAll('li[id^=pt] select')].find((s) => s.value === 'open').closest('form').getAttribute('action'); await b.submit(pid, { state: i ? 'done' : 'later', answer: i ? '' : '₹1,500' }); } await b.submit('/round'); say(/new round/);
  for (const k of ['privacy', 'terms']) { assert.ok(b.dom.querySelector(`form[action$="/legal/${k}"] textarea`).value.includes('# ')); await b.submit(`/legal/${k}/ok`, { name: 'Rukmini Example' }); say(/approval is stored/); }
  const z = await JSZip.loadAsync(await (await b.raw(P('/get/preview.zip'))).arrayBuffer()); assert.ok(z.file('index.html')); assert.ok(!z.file('contact.php'));
  await b.submit('/build/approve', { name: 'Rukmini Example' }); say(/approval of build-001 is stored/);
});
const result = (q, faults = {}, scores = { seo: 95, aeo: 95, geo: 95 }, run = 'run-1') => JSON.stringify({ contract: 'site-loop/1.0', type: 'audit_result', request_id: q.request_id, run_id: run, project_key: q.project_key, build_id: q.build_id, environment: q.environment, review_mode: q.review_mode, status: 'done', message: null, pages_read: 8, scores, coverage: { seo: 0.9, aeo: 1, geo: 1 }, comparison: null, manual_tests: [], ignored_instructions: [],
  findings: CHECKS.checks.map((c) => { const f = faults[c.id]; return { id: c.id, status: f ? 'warn' : 'pass', severity: f ? 'medium' : 'none', confidence: 'high', method: c.method, evidence: f ? [{ page: f, detail: 'made-up detail' }] : [], pages: f ? [f] : [], page_count: f ? 1 : 0, why: c.why, fix: c.fix, route: c.route, reason: null, accepted: null }; }) });
const request = async () => JSON.parse(await (await b.raw(P('/get/audit-request.json'))).text());
test('step 7: request, result, one round with an automatic and an approved change, the next audit passes', async () => {
  await step(7); await b.submit('/crawlers'); await step(7); await b.submit('/audit/request', {}); say(/request is ready/); let q = await request(); assert.equal(q.build_id, 'build-001'); assert.equal(q.address, null);
  await b.submit('/audit/result', {}, { files: { result: [['audit-result.json', Buffer.from('nonsense')]] } }); say(/not an audit result/);
  await b.submit('/audit/result', {}, { files: { result: [['audit-result.json', Buffer.from(result(q, { 'SEO-ONPAGE-DESC-LENGTH': '/faq/', 'SEO-ONPAGE-TITLE-LENGTH': '/about/', 'GEO-ENTITY-SAMEAS': '/' }, { seo: 82, aeo: 95, geo: 80 }))]] } }); say(/Decision: Start a round/); assert.match(b.text(), /I can correct these now/); assert.match(b.text(), /We need the client/);
  await b.go(b.dom.querySelector('a[href*="/change?finding=SEO-ONPAGE-TITLE-LENGTH"]').getAttribute('href')); await b.submit('/audit/propose', { title: 'The people behind Kumudini Lane Salon' }); assert.match(b.text(), /Before/); await b.submit('/audit/decide', { reason: 'x' }, { button: 'yes' }); say(/Approved/);
  await b.submit('/audit/accept', { reason: 'The client has no pages of this kind.' }, { nth: [...b.dom.querySelectorAll('form[action$="/audit/accept"]')].findIndex((f) => f.elements.finding.value === 'GEO-ENTITY-SAMEAS') }); say(/Accepted/);
  await b.submit('/audit/fix'); say(/build-002 is ready/); const fix = JSON.parse(await (await b.raw(P('/get/fix-result.json'))).text()); assert.deepEqual(fix.changes.map((x) => x.outcome), ['changed', 'changed']); assert.equal(fix.to_build, 'build-002');
  await b.submit('/audit/request', {}); q = await request(); assert.equal(q.previous_run_id, 'run-1'); await b.submit('/audit/result', {}, { files: { result: [['audit-result.json', Buffer.from(result(q, { 'GEO-ENTITY-SAMEAS': '/' }, undefined, 'run-2'))]] } }); say(/Decision: Passed/); await b.submit('/audit/ok'); assert.equal(b.at, P('/s/8'));
});
test('step 8: PT-03, the pack is refused and names what is open; after the reply it opens with index.html at the top', async () => {
  assert.match(b.text(), /Open marker on .*SAL3/); assert.match(b.text(), /build-002 has not been approved/); const r = await b.raw(P('/get/launch-pack.zip')); assert.equal(r.status, 303);
  const n = b.dom.querySelectorAll('form[action$="/confirms"] input').length; await b.submit('/confirms', { c: [...Array(n).keys()].map(String) });
  await step(3); for (const f of [...b.dom.querySelectorAll('form[action*="/confirm/"]')].map((x) => x.getAttribute('action'))) { await step(3); await b.submit(f); }
  await step(3); await b.submit('/replies', { 'reply_SAL3.2.hours': 'Tuesday to Sunday, 10:30 am to 8 pm, closed on Monday' }); say(/reply saved|replies saved/); await b.submit('/facts-ok');
  await step(5); const at = [...b.dom.querySelectorAll('.part')].filter((x) => x.querySelector('mark')).map((x) => [...x.querySelectorAll('a')].find((a) => /\/edit\?/.test(a.href)).getAttribute('href')); assert.ok(at.length);
  for (const u of at) { await b.go(u); const v = {}; for (const e of b.dom.querySelectorAll('form[action$="/edit"] [name]')) if (/\[\[TO CONFIRM/.test(e.value)) v[e.name] = e.value.replace(/\[\[TO CONFIRM[^\]]*\]\]/, 'Tuesday to Sunday, 10:30 am to 8 pm, closed on Monday'); await b.submit('/edit', v); }
  await step(5); for (const s of [4, 5]) { await step(s); if (b.has(`form[action$="/fits/${s}"]`)) await b.submit(`/fits/${s}`); } await step(5); await b.submit('/text-ok'); assert.equal(b.at, P('/s/6'), b.note().join(' | ')); await b.submit('/build'); await b.submit('/build/approve', { name: 'Rukmini Example' });
  await step(8); say(/Everything is settled for build-003/); const z = await JSZip.loadAsync(await (await b.raw(P('/get/launch-pack.zip'))).arrayBuffer()); assert.deepEqual(Object.keys(z.files).sort(), ['HOW TO PUT IT ONLINE.txt', 'guide-for-the-client.pdf', 'mail-settings-sample.php', 'project-report.pdf', 'site.zip']);
  const site = await JSZip.loadAsync(await z.file('site.zip').async('nodebuffer')); assert.ok(site.file('index.html') && site.file('.htaccess') && site.file('contact.php')); assert.doesNotMatch(await site.file('index.html').async('string'), /to confirm/i);
  for (const f of ['guide.pdf', 'report.pdf', 'what-you-approve.pdf']) assert.match(Buffer.from(await (await b.raw(P(`/get/${f}`))).arrayBuffer()).subarray(0, 5).toString(), /%PDF/);
});
test('tests by hand: WM-11 to WM-19 with the real domain, a result needs a reason where one is due, and the step ends only when all have a result', async () => {
  await step(8); assert.match(b.text(), /https:\/\/kumudinilane\.example/); assert.doesNotMatch(b.text(), /\{domain\}/); await b.submit('/hand/WM-12', { note: '' }, { button: 'skip' }); say(/why it is not needed/);
  await b.submit('/hand/WM-11', {}, { button: 'pass', files: { shot: [['yes.png', (await S.pictures())[0].bytes]] } }); assert.ok(b.has('#WM-11 a[href*="/file/"]')); await b.submit('/hand/WM-12', { note: 'The domain has no site yet' }, { button: 'skip' });
  for (const w of [13, 14, 15, 16, 17, 18]) await b.submit(`/hand/WM-${w}`, {}, { button: 'pass' }); assert.equal((await data()).done[8], undefined); await b.submit('/hand/WM-19', { note: 'All went well' }, { button: 'skip' }); say(/handed over/);
  await b.submit('/renewals', { domain: '2027-12-01', hosting: '2027-11-20' }); assert.match(await (await b.raw(P('/get/renewals.ics'))).text(), /DTSTART;VALUE=DATE:20271002/);
});
test('settings, versions, download and delete', async () => {
  await b.go('/settings'); await b.submit('/settings/business', { theme: 'plum' }); assert.match(b.html, /data-theme="plum"/); await b.submit('/settings/ai', { key: 'secret-test-key', model: 'm', price_in: '4', price_out: '20', usd_inr: '90' }); assert.doesNotMatch(b.html, /secret-test-key/, 'the key is never shown again'); await b.submit('/settings/link', { address: 'localhost:4320' }); say(/must begin with http/);
  await b.go('/industry'); await b.submit('/industry/prompt', { industry: 'driving school' }); assert.match(b.html, /driving school/); await b.submit('/industry/check', { reply: '{"id":"SAL"}' }); say(/cannot be used yet/);
  await b.go(P('/versions')); assert.match(b.text(), /build-003/); await b.submit('/back/build/1'); say(/version 1 is in use/); await b.submit('/back/build/3');
  const z = await JSZip.loadAsync(await (await b.raw(P('/get/project.zip'))).arrayBuffer()); assert.ok(z.file('project.json')); await b.go(P('/more')); await b.submit('/delete', { name: 'wrong' }); say(/not the same/); await b.submit('/delete', { name: 'Kumudini Lane Salon' }); assert.equal(b.at, '/'); assert.match(b.text(), /Deleted clients/); await b.go(P('/s/3')); assert.equal(b.status, 404);
  assert.doesNotMatch(srv.out(), /Error:|at file:/, srv.out());
});
