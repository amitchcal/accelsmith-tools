// The other ways to run the prompt, "Run straight through", the direct link, a public address, and the small scripts of the pages.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { JSDOM } from 'jsdom';
import { Browser, startServer } from './browser.mjs';
await import('./helpers.mjs');
const S = await import('../samples/practice.mjs'), { CHECKS } = await import('../src/checks-data.mjs');
const open = []; after(async () => { for (const s of open) await (s.stop ? s.stop() : new Promise((r) => { s.closeAllConnections(); s.close(r); })); });
const mock = (fn) => new Promise((ok) => { const s = http.createServer(async (q, r) => { const p = []; for await (const c of q) p.push(c); fn(q, r, Buffer.concat(p).toString()); }); open.push(s); s.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${s.address().port}`)); });
async function begin(env, straight) {
  const srv = await startServer(env); open.push(srv); const b = new Browser(srv.url); await b.go('/start'); await b.submit('/start', { setup: 'test-setup', code: 'kumudini-1', again: 'kumudini-1', owner_reply_email: 'o@example.com' });
  await b.go('/new'); await b.submit('/new', { client: 'Kumudini Lane Salon', pack: 'SAL', ...(straight ? { straight: 'yes' } : {}) }); const id = /\/p\/(\w+)/.exec(b.at)[1]; await b.go(`/p/${id}/s/2`);
  await b.submit('/drop', {}, { files: { files: [['a-answers.pdf', Buffer.from(await S.practicePdf())]] } }); await b.go(`/p/${id}/s/3`); await b.submit('/conflict/0', { take: '0' }); await b.submit('/notsay'); await b.submit('/business');
  const put = (name, v) => { const d = new DatabaseSync(`${srv.data}/site-builder.db`); d.prepare('INSERT INTO setting VALUES(?,?) ON CONFLICT(name) DO UPDATE SET data=excluded.data').run(name, JSON.stringify(v)); d.close(); };
  return { srv, b, id, put, step: (n) => b.go(`/p/${id}/s/${n}`), ended: async () => { for (let i = 0; i < 100; i++) { const j = await (await b.raw(`/p/${id}/job`)).json(); if (j.over) return; await new Promise((r) => setTimeout(r, 100)); } throw new Error('The job did not end'); } };
}
const taskOf = (t) => (/TASK: (\w+)/.exec(t) || [])[1], replyFor = (t) => S.reply({ facts: '1-facts-reply.txt', plan: '2-plan-reply.txt', content: '3-content-reply.txt' }[t]);

test('Own words and "Run straight through": from the facts to a finished site without stopping, the approvals are collected at step 6', async () => {
  const { b, id, step } = await begin({}, true); await b.go('/settings'); await b.submit('/settings/way', { way: 'own' }); await step(3); await b.submit('/facts-ok'); assert.equal(b.at, `/p/${id}/s/6`); assert.match(b.text(), /build-001/); assert.match(b.text(), /plan has not been approved by the client/); assert.match(b.text(), /not read the text yet/);
  await step(4); assert.match(b.text(), /needs polish/); await step(5); assert.doesNotMatch(b.text(), /All faults/);
});
test('Paste and "Run straight through": it stops only for pasting', async () => {
  const { b, id, step } = await begin({}, true); await step(3); await b.submit('/facts-ok'); assert.equal(b.at, `/p/${id}/s/4`); await b.submit('/reply/plan', { reply: S.reply('2-plan-reply.txt') }); assert.equal(b.at, `/p/${id}/s/5`); await b.submit('/reply/content', { reply: S.reply('3-content-reply.txt') }); assert.equal(b.at, `/p/${id}/s/6`); assert.match(b.text(), /build-001/);
});
test('Automatic with Anthropic: estimate, limit, run, cost; a wrong key and a refusal are said in plain words', async () => {
  let mode = 'ok', got = [];
  const base = await mock((q, r, body) => {
    const j = JSON.parse(body || '{}'); got.push([q.headers.authorization === 'Bearer k-test' && !q.headers['x-api-key'], j]);
    if (mode === 'key') { r.writeHead(401, { 'content-type': 'application/json' }); return r.end('{"type":"error","error":{"type":"authentication_error","message":"invalid x-api-key"}}'); }
    r.writeHead(200, { 'content-type': 'text/event-stream' }); const e = (t, d) => r.write(`event: ${t}\ndata: ${JSON.stringify({ type: t, ...d })}\n\n`);
    e('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: j.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10000, output_tokens: 1 } } });
    if (mode === 'ok') { e('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }); const t = replyFor(taskOf(j.messages[0].content)); for (let i = 0; i < t.length; i += 5000) e('content_block_delta', { index: 0, delta: { type: 'text_delta', text: t.slice(i, i + 5000) } }); e('content_block_stop', { index: 0 }); }
    e('message_delta', { delta: { stop_reason: mode === 'ok' ? 'end_turn' : 'refusal', stop_sequence: null }, usage: { output_tokens: 5000 } }); e('message_stop', {}); r.end();
  });
  const { b, id, step, put, ended } = await begin({}, false); await b.go('/settings'); await b.submit('/settings/way', { way: 'automatic' }); await step(3); assert.match(b.text(), /not set up yet/); await b.submit('/facts-ok');
  const ai = { provider: 'anthropic', model: 'claude-opus-5-6', key: 'k-test', base_url: base, price_in: 4, price_out: 20, usd_inr: 90, monthly_limit_inr: 500 }; put('ai', ai);
  await step(4); assert.match(b.text(), /This run costs about ₹/); await b.submit('/auto/plan'); await ended(); await step(4); assert.match(b.text(), /We look at your hair before naming a price/); assert.equal(got[0][0], true, 'only the key from Settings is used'); assert.equal(got[0][1].stream, true);
  await b.go(`/p/${id}/more`); assert.match(b.text(), /₹12\.6/, '10,000 tokens in at $4 and 5,000 out at $20, a dollar at 90 rupees'); 
  await step(4); await b.submit('/plan/approve', { name: 'R' }); mode = 'key'; await b.submit('/auto/content'); await ended(); await step(5); assert.match(b.text(), /does not accept the key/); mode = 'no'; await b.submit('/auto/content'); await ended(); await step(5); assert.match(b.text(), /declined to write/);
  const n = got.length; put('ai', { ...ai, monthly_limit_inr: 20 }); await step(5); await b.submit('/auto/content'); await ended(); await step(5); assert.match(b.text(), /over your monthly limit of ₹20/); assert.equal(got.length, n, 'nothing was sent');
  put('ai', ai); mode = 'ok'; await step(5); await b.submit('/auto/content'); await ended(); await step(5); assert.match(b.text(), /One stylist, from start to finish/);
});
test('Automatic with Google, and straight through: plan, text and site in one go; the warning about the free key stands first', async () => {
  const seen = [], base = await mock((q, r, body) => { seen.push(q.url); const t = taskOf(JSON.parse(body).contents[0].parts[0].text); r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { text: replyFor(t) }] } }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 100 } })); });
  const { b, id, step, put, ended } = await begin({}, true); put('ai', { provider: 'gemini', model: 'some-model', key: 'g', base_url: base, price_in: 1, price_out: 1, usd_inr: 90, monthly_limit_inr: 500 }); put('run_way', 'automatic');
  await step(3); assert.match(b.text(), /content sent on its free plan is used to improve its products/); await b.submit('/facts-ok'); await ended(); assert.equal(seen.length, 2); assert.match(seen[0], /models\/some-model:generateContent/); await step(6); assert.match(b.text(), /build-001/); void id;
});
test('direct link on one computer: request, progress, needs reading, result; and a public address goes into the messages', async () => {
  let q0 = null, state = 'reading', auth = [];
  const audit = await mock((q, r, body) => {
    auth.push(q.headers.authorization); const send = (c, j) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(j ? JSON.stringify(j) : ''); };
    if (q.method === 'POST' && q.url.endsWith('/audits')) { q0 = JSON.parse(body); return send(202, { run_id: 'run-1' }); }
    if (q.url.endsWith('/result')) return send(200, { contract: 'site-loop/1.0', type: 'audit_result', request_id: q0.request_id, run_id: 'run-1', project_key: q0.project_key, build_id: q0.build_id, environment: 'preview', review_mode: q0.review_mode, status: 'done', message: null, pages_read: 8, scores: { seo: 95, aeo: 95, geo: 95 }, coverage: { seo: 1, aeo: 1, geo: 1 }, findings: CHECKS.checks.map((c) => ({ id: c.id, status: 'pass', severity: 'none', method: c.method, evidence: [], pages: [], page_count: 0, why: c.why, fix: c.fix, route: c.route })), comparison: null, manual_tests: [], ignored_instructions: [] });
    if (q.url.endsWith('/link-test')) return send(404, {}); return send(200, { run_id: 'run-1', state, pages_read: 4, audit_url: 'https://audit.example/a/1', message: '' });
  });
  const { b, id, step } = await begin({ PUBLIC_URL: 'https://builder.example' }, true); await b.go('/settings'); await b.submit('/settings/link', { address: audit, key: 'link-key' }); await b.submit('/settings/link-test'); assert.match(b.note().join(), /link works/); await b.submit('/settings/way', { way: 'own' });
  await step(2); assert.match(b.html, /https:\/\/builder\.example\/f\/[0-9a-f]{48}/); await step(3); await b.submit('/facts-ok'); await step(6); assert.match(b.html, /https:\/\/builder\.example\/r\/[0-9a-f]{48}\//); await step(7); await b.submit('/crawlers', { training: 'block' }); await b.submit('/build'); assert.match(await (await b.raw(`/p/${id}/site/2/robots.txt`)).text(), /Disallow: \//);
  await step(7); await b.submit('/audit/request', {}); assert.match(q0.address, /^https:\/\/builder\.example\/v\/[0-9a-f]{48}\/$/); assert.deepEqual(q0.ai_crawlers, { search: 'allow', training: 'block' }); assert.equal(auth.at(-1), 'Bearer link-key'); const watch = b.dom.querySelector('[data-watch*="/audit/look/"]').dataset.watch;
  let j = await (await b.raw(watch)).json(); assert.equal(j.over, false); assert.match(j.text, /4 pages read/); state = 'needs_reading'; j = await (await b.raw(watch)).json(); assert.equal(j.over, true); await step(7); assert.match(b.text(), /waits for you/); assert.ok(b.has('a[href="https://audit.example/a/1"]')); state = 'done'; await b.submit(b.dom.querySelector('form[action*="/audit/again/"]').getAttribute('action').replace(/^.*?(\/audit)/, '$1')); j = await (await b.raw(watch)).json(); assert.equal(j.over, true); await step(7); assert.match(b.text(), /Passed/);
});

const run = async (html, file, url, more = () => {}) => { const d = new JSDOM(html, { runScripts: 'outside-only', url, pretendToBeVisual: true }); more(d.window); d.window.eval(fs.readFileSync(new URL(`../public/${file}`, import.meta.url), 'utf8')); return d.window; };
test('page scripts: copy, count, a list of dropped files', async () => {
  let copied = ''; const w = await run('<div class="copy"><textarea id="c1" readonly>TEXT</textarea><button data-copy="c1">Copy</button><span class="said"></span></div><input data-count="30-60" value="abc"><form><button>x</button></form>', 'app.js', 'http://192.168.1.5:4310/', (x) => { x.document.execCommand = () => { copied = x.document.activeElement.value; return true; }; });
  w.document.querySelector('[data-copy]').click(); assert.equal(copied, 'TEXT', 'also without https, over Wi-Fi'); assert.equal(w.document.querySelector('.said').textContent, 'Copied'); assert.match(w.document.querySelector('.hint').textContent, /3 characters\. Wanted: 30 to 60/);
});
test('page scripts: the client taps a part, writes a note, and it is sent with page and section', async () => {
  const sent = [], w = await run('<main><section id="about-story"><h2>Our story</h2><a href="/x">Link</a></section></main>', 'review.js', 'http://localhost/r/abc/about/', (x) => { x.fetch = (u, o) => { sent.push([u, JSON.parse(o.body)]); return Promise.resolve({ json: () => ({ ok: true, message: 'Thank you.' }) }); }; });
  const d = w.document; d.querySelector('.rv-btn').click(); d.querySelector('#about-story a').click(); assert.equal(d.querySelector('.rv-box').hidden, false); assert.equal(d.querySelector('.rv-where').textContent, 'Our story'); d.querySelector('#rv-want').value = 'Shorter'; d.querySelector('.rv-box').dispatchEvent(new w.Event('submit', { cancelable: true })); await new Promise((r) => setTimeout(r, 20));
  assert.equal(sent[0][0], '/r/abc/point'); assert.equal(sent[0][1].page, '/about/'); assert.equal(sent[0][1].section, 'about-story'); assert.equal(sent[0][1].want, 'Shorter'); assert.equal(d.querySelector('.rv-said').textContent, 'Thank you.');
});
test('page scripts: measuring reports a script error and a missing picture to the builder', async () => {
  const got = []; const w = await run('<p>Hello</p><img src="missing.png">', 'measure.js', 'http://localhost/p/1/site/1/', (x) => { x.parent = x; x.addEventListener('message', (e) => got.push(e.data)); const i = x.document.images[0]; Object.defineProperty(i, 'complete', { value: true }); });
  w.dispatchEvent(new w.ErrorEvent('error', { message: 'boom' })); w.dispatchEvent(new w.Event('load')); await new Promise((r) => setTimeout(r, 900)); assert.ok(got[0]?.measured.some((x) => /Script error: boom/.test(x.what))); assert.ok(got[0].measured.some((x) => /does not load/.test(x.what)));
});
test('page scripts: the three previews always fit the row, and the page inside loses no width to a scrollbar', async () => {
  const views = [360, 768, 1280].map((w) => `<figure data-w="${w}"><div class="frame"><iframe title="x"></iframe></div></figure>`).join(''), modes = ['all', '360', '768', '1280'].map((m) => `<button type="button" data-mode="${m}">${m}</button>`).join('');
  for (const room of [300, 560, 720, 907, 1194, 1600]) {
    const w = await run(`<select id="page-pick" data-base="/p/1/site/1/"><option value="/">Home</option><option value="/about/">About</option></select><div class="modes">${modes}<a id="page-open"></a></div><div class="views">${views}</div>`, 'app.js', 'http://localhost/p/1/s/6', (x) => Object.defineProperty(x.document.querySelector('.views'), 'clientWidth', { value: room }));
    const d = w.document, seen = () => [...d.querySelectorAll('figure')].filter((f) => !f.hidden), wide = (f) => parseFloat(f.querySelector('.frame').style.width);
    const sum = seen().reduce((n, f) => n + wide(f), 0) + 2 * 18; if (room >= 720) assert.ok(sum <= room, `${sum} in ${room}`); for (const f of seen()) assert.ok(wide(f) <= room);
    for (const m of ['360', '768', '1280']) { d.querySelector(`button[data-mode="${m}"]`).click(); assert.deepEqual(seen().map((f) => f.dataset.w), [m]); assert.ok(wide(seen()[0]) <= room); const i = seen()[0].querySelector('iframe'), k = Number(/scale\(([\d.]+)\)/.exec(i.style.transform)[1]); assert.equal(i.style.width, `${m}px`); assert.ok(k <= 1 && Number(m) * k <= room); assert.match(i.contentDocument.head.textContent, /scrollbar-width:none/); }
    d.querySelector('button[data-mode="all"]').click(); assert.equal(seen().length, 3); d.querySelector('select').value = '/about/'; d.querySelector('select').dispatchEvent(new w.Event('change')); assert.match(d.querySelector('#page-open').href, /site\/1\/about\/$/);
  }
});
test('page scripts: measuring names what makes a page too wide, a scrollbar inside the page, and a button below the first screen', async () => {
  const got = [], w = await run('<div class="hero"><a class="btn" href="#">Write to us</a></div><div class="band"><p>Hello</p></div><div class="inner" style="overflow-x:auto">Table</div>', 'measure.js', 'http://localhost/p/1/site/1/', (x) => {
    x.parent = x; x.addEventListener('message', (e) => got.push(e.data)); const put = (o, k, v) => Object.defineProperty(o, k, { value: v, configurable: true }), box = (l, t, r, b) => () => ({ left: l, top: t, right: r, bottom: b, width: r - l, height: b - t });
    put(x, 'innerWidth', 1280); put(x, 'innerHeight', 551); put(x.document.documentElement, 'clientWidth', 1263); put(x.document.documentElement, 'scrollWidth', 1280);
    const q = (s) => x.document.querySelector(s); q('.hero').getBoundingClientRect = box(0, 0, 1263, 700); q('.btn').getBoundingClientRect = box(40, 600, 200, 648); q('.band').getBoundingClientRect = box(0, 700, 1280, 800); q('.band p').getBoundingClientRect = box(20, 710, 300, 740); q('.inner').getBoundingClientRect = box(0, 800, 1263, 900); put(q('.inner'), 'scrollWidth', 1500); put(q('.inner'), 'clientWidth', 1263);
  });
  assert.match([...w.document.querySelectorAll('style')].at(-1).textContent, /overflow-y:scroll.*width:17px/); w.dispatchEvent(new w.Event('load')); await new Promise((r) => setTimeout(r, 900)); const all = got[0].measured.map((x) => x.what).join('\n');
  assert.match(all, /sideways scrollbar, it is 17 pixels too wide, because of <div band>/); assert.match(all, /own sideways scrollbar: <div inner>/); assert.match(all, /below the edge of a window 1280 by 551/);
});
