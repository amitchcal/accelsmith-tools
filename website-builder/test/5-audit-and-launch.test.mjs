import { practice } from './helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import JSZip from 'jszip';
const db = await import('../src/db.mjs');
const W = await import('../src/work.mjs');
const A = await import('../src/audit.mjs');
const L = await import('../src/launch.mjs');
const F = await import('../src/facts.mjs');
const { CHECKS } = await import('../src/checks-data.mjs');
const { reply, pictures } = await import('../samples/practice.mjs');

const id = db.createProject({ client: 'Kumudini Lane Salon', pack: 'SAL', pages: 6, options: {} }).id;
W.takeAnswers(id, { way: 'exact', answers: practice() });
for (const x of await pictures()) db.addFile(id, 'picture', x.name, x.bytes, { shows: x.shows, who: x.who, permission: x.permission });
W.editFacts(id, (s) => { s.conflicts[0].decision = { take: 0 }; s.not_say_ok = s.business_ok = true; });
W.acceptPlan(id, reply('2-plan-reply.txt')); W.acceptContent(id, reply('3-content-reply.txt')); await W.makeBuild(id);

let run = 0;
/** A made-up result: everything passes except what is named. */
const result = (req, faults = {}, o = {}) => ({ contract: 'site-loop/1.0', type: 'audit_result', request_id: req.request_id, run_id: `run-${++run}`, project_key: req.project_key, build_id: req.build_id, environment: req.environment, review_mode: req.review_mode, status: 'done', message: null, pages_read: 8, scores: { seo: 95, aeo: 95, geo: 95 }, coverage: { seo: 1, aeo: 1, geo: 1 }, comparison: null, manual_tests: [], ignored_instructions: [], ...o,
  findings: CHECKS.checks.map((c) => { const f = faults[c.id]; return { id: c.id, status: f ? f.status || 'warn' : 'pass', severity: f ? f.severity || 'low' : 'none', confidence: 'high', method: f?.method || c.method, evidence: f ? [{ page: f.page || '/', detail: f.detail || 'x' }] : [], pages: f ? [f.page || '/'] : [], page_count: f ? 1 : 0, why: c.why, fix: c.fix, route: c.route, reason: null, accepted: f?.accepted || null }; }) });
const R = (faults, o = {}) => ({ ...result({ request_id: 'a', project_key: 'k', build_id: 'b', environment: 'preview', review_mode: 'paste' }, faults, o), ...o });
const DESC = 'SEO-ONPAGE-DESC-LENGTH', TITLE = 'SEO-ONPAGE-TITLE-DUP', THIN = 'SEO-CONTENT-THIN', MED = { severity: 'medium' };

test('the stop rule: a made-up result for each of the eight rows', () => {
  const d = (o) => { const x = A.decide(o); return [x.row, x.decision]; };
  assert.deepEqual(d({ result: R({}, { status: 'partial', message: 'stopped' }) }), [1, 'ERROR']);
  const s = A.decide({ result: R({}, { environment: 'live' }), before: R({}), round: 2 }); assert.equal(s.newSeries, true); assert.equal(s.round, 0); assert.equal(s.decision, 'PASS'); assert.equal(s.comparison, null);
  assert.deepEqual(d({ result: R({ [TITLE]: MED }), before: R({}), round: 1 }), [3, 'UNDO']);
  assert.deepEqual(d({ result: R({}) }), [4, 'PASS']);
  assert.deepEqual(d({ result: R({ [DESC]: {} }) }), [4, 'PASS'], 'a low finding does not hold up a site with good scores');
  assert.deepEqual(d({ result: R({ [DESC]: {} }, { scores: { seo: 80, aeo: 95, geo: 95 } }) }), [7, 'FIX']);
  assert.deepEqual(d({ result: R({ [TITLE]: MED }), before: R({ [TITLE]: MED, [DESC]: {} }), round: 3 }), [5, 'STOP']);
  assert.deepEqual(d({ result: R({ [TITLE]: MED }), before: R({ [TITLE]: MED }), round: 1 }), [6, 'STOP']);
  assert.deepEqual(d({ result: R({ [TITLE]: MED }) }), [7, 'FIX']);
  assert.deepEqual(d({ result: R({ [THIN]: MED }) }), [8, 'WAIT']);
  assert.deepEqual(d({ result: R({ [TITLE]: MED }), outcomes: { [TITLE]: 'needs_owner' } }), [8, 'WAIT']);
  assert.deepEqual(d({ result: R({ [TITLE]: MED }), accepted: { [TITLE]: 'reason' } }), [4, 'PASS']);
  assert.deepEqual(d({ result: R({ [TITLE]: { severity: 'high' } }), before: R({ [TITLE]: MED }), accepted: { [TITLE]: 'reason' }, round: 1 }), [3, 'UNDO'], 'an acceptance ends when the finding becomes worse');
  assert.deepEqual(d({ result: R({ 'SEO-TECH-HSTS': { severity: 'high' } }) }), [4, 'PASS'], 'a live check never holds up a preview');
  const reading = R({}); reading.findings[0].status = 'needs_reading'; assert.match(A.decide({ result: reading }).reason, /1 checks still need reading/);
});
test('two audits are compared finding by finding', () => {
  const b = R({ [TITLE]: MED, [DESC]: {}, [THIN]: MED }), n = R({ [DESC]: {}, 'SEO-CRAWL-ORPHANS': MED }); n.findings.find((f) => f.id === THIN).status = 'not_assessed';
  const c = A.compare(b, n); assert.deepEqual(c.fixed, [TITLE]); assert.deepEqual(c.still_open, [DESC]); assert.deepEqual(c.worse, ['SEO-CRAWL-ORPHANS']); assert.deepEqual(c.not_comparable, [THIN]);
  const m = R({}); m.findings.find((f) => f.id === TITLE).method = 'another way'; assert.deepEqual(A.compare(b, m).not_comparable, [TITLE], 'decided in another way is never counted as fixed');
});
test('the request has the agreed form', () => {
  const { request: q } = A.makeRequest(id); assert.equal(q.build_id, 'build-001'); assert.equal(q.previous_run_id, null); assert.equal(q.address, null); assert.equal(q.live_domain, 'kumudinilane.example');
  assert.deepEqual(q.search_phrases, ['salon near Lake Gardens', 'hair colour correction Kolkata', 'bridal makeup in Lake Gardens']); assert.equal(q.questions.length, 3); assert.deepEqual(q.ai_crawlers, { search: 'allow', training: 'allow' });
});
test('wrong results are refused in plain words', () => {
  const { request: q } = A.makeRequest(id);
  assert.throws(() => A.takeResult(id, 'x'), /not an audit result/); assert.throws(() => A.takeResult(id, JSON.stringify({ ...result(q), project_key: 'other' })), /belongs to the project/);
  assert.throws(() => A.takeResult(id, JSON.stringify({ ...result(q), build_id: 'build-009' })), /build-009/); assert.throws(() => A.takeResult(id, JSON.stringify({ ...result(q), request_id: 'zz' })), /does not answer a request/);
});
test('a whole round: an automatic finding is corrected in a new build, an approve finding waits for the yes, a client finding becomes a question', async () => {
  const { request: q } = A.makeRequest(id), a = A.takeResult(id, JSON.stringify(result(q, { [DESC]: { page: '/faq/', severity: 'medium' }, [TITLE]: { ...MED, page: '/about/' }, 'GEO-ENTITY-SAMEAS': MED }, { scores: { seo: 80, aeo: 90, geo: 70 } })));
  assert.equal(a.decision.decision, 'FIX'); const g = A.groups(a, A.auditState(id)); assert.deepEqual([g.auto.length, g.approve.length, g.client.length], [1, 1, 1]);
  const before = structuredClone(W.contentOf(id));
  const pr = A.propose(id, TITLE, '/about/', null, { typed: { title: 'Who runs the salon and why | Kumudini Lane Salon' } }); assert.equal(pr.state, 'waiting');
  assert.equal(W.contentOf(id).pages[3].title, before.pages[3].title, 'nothing changes before the yes');
  const bad = A.propose(id, TITLE, '/about/', null, { typed: { title: 'The salon with 10,000 clients | Kumudini Lane Salon' } }); assert.throws(() => A.decideProposal(id, bad.n, true), /10,000/); A.decideProposal(id, bad.n, false);
  A.decideProposal(id, pr.n, true);
  const fix = await A.fixRound(id), by = Object.fromEntries(fix.changes.map((c) => [c.finding_id, c]));
  assert.equal(fix.from_build, 'build-001'); assert.equal(fix.to_build, 'build-002'); assert.equal(by[DESC].outcome, 'changed'); assert.equal(by[TITLE].outcome, 'changed'); assert.equal(by[TITLE].approved_by, 'owner'); assert.equal(by['GEO-ENTITY-SAMEAS'].outcome, 'needs_client');
  const now = W.contentOf(id); assert.notEqual(now.pages[4].description, before.pages[4].description); assert.ok(now.pages[4].description.length >= 70 && now.pages[4].description.length <= 160); assert.equal(now.pages[3].title, 'Who runs the salon and why | Kumudini Lane Salon');
  assert.match(String(W.buildFiles(id, 2).get('about/index.html')), /Who runs the salon and why/); assert.deepEqual(W.buildOf(id).checks, []); assert.equal(A.auditState(id).round, 1);
});
test('a finding that became worse: back to the earlier build, and that change is left out of the next round', async () => {
  const { request: q } = A.makeRequest(id), a = A.takeResult(id, JSON.stringify(result(q, { 'GEO-ENTITY-SAMEAS': MED, 'SEO-CONTENT-KEYWORDS': MED })));
  assert.equal(q.previous_run_id, 'run-' + (run - 1)); assert.equal(a.decision.decision, 'UNDO');
  assert.equal(A.undo(id), 'build-001'); assert.equal(W.buildOf(id).name, 'build-001'); assert.equal(W.contentOf(id).pages[3].title, 'About Rukmini and the salon | Kumudini Lane Salon');
  assert.equal(A.auditState(id).round, 1, 'the undone round still counts'); assert.ok(A.auditState(id).left_out.includes(TITLE));
  const fix = await A.fixRound(id); assert.equal(fix.changes.find((c) => c.finding_id === TITLE).outcome, 'blocked'); assert.equal(fix.to_build, 'build-003');
});
test('accepting needs a reason, and the decision is worked out again at once', () => {
  const { request: q } = A.makeRequest(id); A.takeResult(id, JSON.stringify(result(q, { [THIN]: MED, 'GEO-ENTITY-SAMEAS': MED }))); assert.throws(() => A.accept(id, THIN, ' '), /reason/);
  assert.equal(A.accept(id, THIN, 'Short on purpose').decision.decision, 'WAIT'); assert.equal(A.accept(id, 'GEO-ENTITY-SAMEAS', 'The client has no pages yet').decision.decision, 'PASS');
});
test('the direct link: request, progress, waiting for reading, result, and a wrong key', async (t) => {
  let step = 0, got = null, fixes = 0; const srv = http.createServer(async (req, res) => {
    let b = ''; for await (const c of req) b += c; const say = (s, j) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(j ? JSON.stringify(j) : undefined); };
    if (req.headers.authorization !== 'Bearer good') return say(401, {}); if (req.method === 'POST' && req.url.endsWith('/fix-result')) { fixes++; return say(204); }
    if (req.method === 'POST') { got = JSON.parse(b); return say(202, { run_id: 'linked-1' }); } if (req.url.endsWith('/result')) return say(200, result(got, {}, { run_id: 'linked-1' }));
    if (req.url.endsWith('/linked-1')) return say(200, { run_id: 'linked-1', state: ['reading', 'needs_reading', 'done'][step++], pages_read: 3, audit_url: 'https://audit.example/1', message: 'm' }); say(404, {});
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); t.after(() => srv.close()); db.setSetting('audit_tool_address', `http://127.0.0.1:${srv.address().port}/`); db.setSetting('audit_tool_key', 'bad');
  await assert.rejects(A.testLink(), /does not accept the key/); db.setSetting('audit_tool_key', 'good'); assert.match(await A.testLink(), /works/);
  const { rowId } = A.makeRequest(id, { address: 'https://builder.example/v/abc/' }); await A.startLinked(id, rowId); assert.equal(got.type, 'audit_request'); assert.equal(fixes, 1);
  assert.equal((await A.lookLinked(id, rowId)).state, 'reading'); const w = await A.lookLinked(id, rowId); assert.equal(w.state, 'needs_reading'); assert.equal(w.audit_url, 'https://audit.example/1'); assert.equal((await A.lookLinked(id, rowId)).decision.decision, 'PASS');
});
test('PT-03 the launch pack is refused while something is open, and names it; then site.zip opens with index.html at the top', async () => {
  await assert.rejects(L.launchPack(id), (e) => { const t = e.blockers.map((b) => b.what).join('\n'); for (const m of [/opening hours of Jodhpur Park \(SAL3\)/, /known only from a call/, /Automatic reply/, /What we will not bend on/, /privacy page/, /terms page/, /has not been approved/, /Every price and the date/]) assert.match(t, m); return true; });
  W.editFacts(id, (s) => { F.answerFollowUp(s, 'SAL3.2.hours', 'Wednesday to Monday, 11:00 to 19:00. Closed on Tuesday', '2026-12-30'); for (const f of s.facts) if (f.status === 'from call') f.confirmed_at = '2026-12-30'; for (const c of s.confirm) c.done = true; });
  const c = structuredClone(W.contentOf(id)), b = c.pages[5].sections[2].items[1]; b.extra = '+91 00000 00002. Wednesday to Monday, 11:00 to 19:00. Closed on Tuesday'; W.saveContent(id, c);
  db.changeProject(id, (d) => { d.legal_ok = { privacy: true, terms: true }; d.drafts_ok = Object.fromEntries(L.draftedTexts(id).map((x) => [x.key, true])); });
  assert.ok(L.launchBlockers(id).some((x) => /Make a new build/.test(x.what))); const n = await W.makeBuild(id); W.approve(id, 'build', 'Rukmini Example', '2026-12-30', n.name);
  assert.deepEqual(L.launchBlockers(id), []);
  const z = await JSZip.loadAsync(await L.launchPack(id)); assert.deepEqual(Object.keys(z.files).sort(), ['HOW TO PUT IT ONLINE.txt', 'guide-for-the-client.pdf', 'mail-settings-sample.php', 'project-report.pdf', 'site.zip']);
  const s = await JSZip.loadAsync(await z.file('site.zip').async('nodebuffer')); assert.ok(s.file('index.html')); assert.doesNotMatch(await s.file('contact/index.html').async('string'), /to confirm|data-test/);
  assert.equal((await z.file('project-report.pdf').async('nodebuffer')).subarray(0, 5).toString(), '%PDF-');
});
test('deleting a client removes everything and leaves one note', () => { db.deleteProject(id); assert.equal(db.project(id), null); assert.equal(db.files(id).length, 0); assert.equal(db.rows(id, 'facts').length, 0); assert.match(db.notes()[0].text, /deleted/); });
