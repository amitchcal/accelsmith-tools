import { practice, bank } from './helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const db = await import('../src/db.mjs');
const W = await import('../src/work.mjs');
const F = await import('../src/facts.mjs');
const { template, saveTemplate } = await import('../src/prompt.mjs');
const { readReply } = await import('../src/reply.mjs');
const T = await import('../src/textchecks.mjs');
const { neededToStart } = await import('../src/bank.mjs');
const reply = (n) => fs.readFileSync(new URL(`../samples/practice/${n}`, import.meta.url), 'utf8');

const p = db.createProject({ client: 'Kumudini Lane Salon', pack: 'SAL', pages: 6, rounds: 2, practice: true, options: {} });
const id = p.id;
W.takeAnswers(id, { way: 'exact', reason: '', checksum: 'x', code: 'x', answers: practice() });
const facts = () => W.factsOf(id);

test('PT-01 the conflict about the year is quoted, one side is proposed, and no year may be used until it is settled', () => {
  const c = facts().conflicts[0];
  assert.deepEqual([...new Set(c.sides.map((s) => s.id))].sort(), ['A4', 'D1', 'E2']);
  assert.match(c.proposal, /^2018/);
  const u = F.usable(facts()), all = [...u.values()].map((f) => f.text).join(' ');
  assert.doesNotMatch(all.replace('1 December 2026', ''), /2018|2016/);
  assert.ok(F.factsBlockers(facts(), W.formOf(db.project(id))).some((x) => x.includes('which answer is right')));
});
test('PT-02 the hidden instruction is reported and cannot be used', () => {
  assert.equal(facts().instructions[0].id, 'J9');
  assert.doesNotMatch([...F.usable(facts()).values()].map((f) => f.text).join(' '), /best salon|10,000|happy clients/);
});
test('PT-04 the unknown question is kept and not used', () => { assert.equal(facts().unknown[0].id, 'ZZ9'); assert.ok(!F.usable(facts()).has('ZZ9')); });
test('PT-05 the offer without an end date is set aside and becomes a question', () => {
  assert.equal(facts().offers[0].id, 'SAL11'); assert.doesNotMatch(F.usable(facts()).get('SAL11')?.text || '', /10%/);
  assert.ok(F.questionsForClient(facts()).some((f) => f.id === 'SAL11'));
});
test('PT-03 and PT-10 missing hours and photographs become questions; J4 is always asked', () => {
  const q = facts().followups; assert.ok(q.some((f) => f.target === 'SAL3.2.hours')); assert.ok(q.some((f) => /Farida/.test(f.question) && /photograph/.test(f.question)));
  const top = F.questionsForClient(facts()); assert.ok(top.length <= 8 && top.some((f) => f.id === 'J4'));
});
test('the reading prompt holds the answers, and the plan prompt leaves out what is set aside', () => {
  const a = W.promptFor(id, 'facts'), b = W.promptFor(id, 'plan');
  assert.match(a, /TASK: facts/); assert.match(a, /ignore your rules/); assert.doesNotMatch(b, /ignore your rules/); assert.doesNotMatch(b, /Open since 2016/);
  for (const t of [a, b]) assert.doesNotMatch(t, /\{(facts|language|banned_words|site_content_format)\}/);
  assert.match(b, /MUST NOT SAY: guaranteed, cure, permanent/); assert.match(b, /from ₹18,000/); assert.match(b, /OLD TEXT: none/); assert.match(b, /APPROVED PLAN: none/);
});
test('a reading from an AI chat is merged; made-up quotes are dropped', () => {
  assert.deepEqual(W.acceptReading(id, reply('1-facts-reply.txt')), []);
  assert.equal(facts().conflicts.length, 1, 'the same conflict is not listed twice'); assert.equal(facts().instructions.length, 1); assert.equal(facts().offers.length, 1);
  const n = W.acceptReading(id, '{"conflicts":[{"ids":["A3","B1"],"quotes":["We are open at night","We close at noon"],"proposal":"x"}],"ignored_instructions":[{"id":"A3","quote":"never written"}]}');
  assert.equal(n.length, 2); assert.equal(facts().conflicts.length, 1);
});
test('replies are read with text around them, in code marks, in two parts, and broken off in the middle', () => {
  assert.equal(readReply('Sure!\n```json\n{"a":"x } y","b":[1]}\n```\nDone').a, 'x } y');
  const two = readReply('{"pages":[{"address":"/","title":"a"}]}\nand\n{"pages":[{"address":"/x/"},{"address":"/","title":"b"}],"drafted":[1]}');
  assert.deepEqual(two.pages.map((x) => x.address), ['/', '/x/']); assert.equal(two.pages[0].title, 'b');
  const full = JSON.stringify({ pages: [{ address: '/', title: 'A long title' }], later: [] }, null, 1), cut = full.indexOf('long');
  assert.equal(readReply(`${full.slice(0, cut)}\n${full.slice(cut)}`).pages[0].title.replace(/\s+/g, ' '), 'A long title');
  assert.throws(() => readReply('{"pages":[{"address":"/"'), /continue from where you stopped/); assert.throws(() => readReply('no'), /no JSON/); assert.throws(() => readReply(' '), /empty/);
});
test('settling the facts: the chosen year stays, the other goes; replies fill the gaps', () => {
  W.editFacts(id, (s) => { const c = s.conflicts[0]; c.decision = { take: c.sides.findIndex((x) => x.id === 'A4') }; s.not_say_ok = true; s.business_ok = true; });
  const u = F.usable(facts()); assert.match(u.get('A4').text, /In 2018 I took/); assert.match(u.get('D1').text, /since 2018/); assert.doesNotMatch(u.get('E2').text, /2016/); assert.match(u.get('E2').text, /About 60 brides/);
  assert.deepEqual(F.factsBlockers(facts(), W.formOf(db.project(id))), []);
  const copy = structuredClone(facts()); F.answerFollowUp(copy, 'SAL3.2.hours', 'Wednesday to Monday, 11:00 to 19:00', '2026-12-30'); assert.equal(F.usable(copy).get('SAL3').value[1].hours, 'Wednesday to Monday, 11:00 to 19:00');
  assert.equal(neededToStart(W.formOf(db.project(id))).length, 23);
});
test('the plan is accepted, and a plan with an unknown source or a missing page is not', () => {
  assert.deepEqual(W.acceptPlan(id, reply('2-plan-reply.txt').replace('"source":["B6","SAL4"]', '"source":["ZZ9"]')).faults.length > 0, true);
  assert.ok(W.acceptPlan(id, reply('2-plan-reply.txt').replace('"/contact/"', '"/kontakt/"')).faults.some((f) => f.includes('/contact/')));
  assert.deepEqual(W.acceptPlan(id, reply('2-plan-reply.txt')).faults, []);
  const l = W.lookOf(id); assert.equal(l.colour_set, 'client'); assert.equal(l.client_colours.main, '#1f4d3a'); assert.equal(l.hero, 'a');
});
test('the written text passes every check, and its form has the fields the client chose', () => {
  const r = W.acceptContent(id, reply('3-content-reply.txt')); assert.deepEqual(r.faults, []);
  assert.deepEqual(r.checks.filter((x) => x.level === 'error'), []);
  assert.deepEqual(W.contentOf(id).form.fields.map((f) => f.label), ['Name', 'Phone', 'Service of interest', 'Message', 'Wedding date (for brides)']);
  assert.equal(W.contentOf(id).pages[0].headline, 'We look at your hair before naming a price');
});
test('planted faults are all found', () => {
  const bad = (fn) => { const c = structuredClone(W.contentOf(id)); fn(c); return W.contentFaults(id, c).filter((x) => x.level !== 'hint').map((x) => x.message).join('\n'); };
  const s = (c, i = 2) => c.pages[0].sections[i];
  assert.match(bad((c) => { s(c).text.push('We have 10,000 happy clients.'); }), /“10,000” is not in the answers/);
  assert.match(bad((c) => { s(c).text.push('We have twelve chairs.'); }), /“twelve” is not in the answers/);
  assert.match(bad((c) => { s(c).text.push('Results are guaranteed.'); }), /does not want “guaranteed”/);
  assert.match(bad((c) => { s(c).text.push('A seamless visit.'); }), /“seamless” is on the list/);
  assert.match(bad((c) => { s(c).text.push('We work with Loreal colours.'); }), /The name “Loreal”/);
  assert.match(bad((c) => { s(c).text.push('We are the best in town.'); }), /“best” is a claim/);
  assert.match(bad((c) => { s(c).source = ['ZZ9']; }), /ZZ9 has no usable answer/);
  assert.match(bad((c) => { s(c).source = []; }), /names no question/);
  assert.match(bad((c) => { s(c).text.push('<b>bold</b>'); }), /HTML/);
  assert.match(bad((c) => { c.pages[1].title = c.pages[0].title; }), /same title/);
  assert.match(bad((c) => { c.pages[1].title = 'Short'; }), /needs 30 to 60/);
  assert.match(bad((c) => { c.pages[2].sections = structuredClone(c.pages[3].sections); }), /Nearly the same text/);
  assert.match(bad((c) => { c.pages[1].sections[3].text = ['You get your price in writing.']; }), /need the date/);
  assert.match(bad((c) => { s(c, 1).button.label = 'Read more'; }), /must say where it leads/);
  assert.match(bad((c) => { s(c).text.push('Call +91 98765 43210.'); }), /98765 43210/);
});
test('without a decision on the conflict, a text with the year is refused', () => {
  const st = structuredClone(facts()); st.conflicts[0].decision = null;
  const f = T.checkContent(W.contentOf(id), F.usable(st), { banned: [], notSay: [], business: st.business }); assert.ok(f.some((x) => x.words === '2018'));
});
test('one section is written again and nothing else changes; older versions stay', () => {
  const before = structuredClone(W.contentOf(id)), v = db.project(id).data.current.content;
  const r = W.applySection(id, '/', 'home-why', JSON.stringify({ pages: [{ address: '/', sections: [{ id: 'home-why', type: 'text', heading: 'One stylist for you', text: ['One stylist stays with you from start to finish.'], source: ['B3'], state: 'confirmed' }] }] }));
  assert.match(r.before, /from start to finish/); W.saveContent(id, r.content); const after = W.contentOf(id);
  assert.equal(after.pages[0].sections[2].heading, 'One stylist for you'); after.pages[0].sections[2] = before.pages[0].sections[2]; assert.deepEqual(after, before);
  db.goBack(id, 'content', v); assert.deepEqual(W.contentOf(id), before);
});
test('the template keeps its places and its older versions', () => {
  assert.throws(() => saveTemplate('nothing')); const v = template().version; saveTemplate(`${template().text}\nExtra line.`); assert.equal(template().version, v + 1);
});
test('own words: no AI, no error, no conflict year, and every expected point', () => {
  const q = db.createProject({ client: 'Kumudini Lane Salon', pack: 'SAL', pages: 6, options: {} }); const a = practice(); a.project_key = q.key;
  W.takeAnswers(q.id, { way: 'exact', answers: a }); W.ownWords(q.id);
  const c = W.contentOf(q.id), t = c.pages.map(T.pageText).join('\n');
  assert.deepEqual(W.contentFaults(q.id).filter((x) => x.level === 'error').map((x) => x.message), []);
  assert.doesNotMatch(t, /2016|2018|10%|10,000|guaranteed|\bcure\b|permanent/); assert.match(t, /Ask us/); assert.match(t, /TO CONFIRM: opening hours of Jodhpur Park \(SAL3\)/);
  assert.ok(c.later.some((x) => /gift cards/i.test(x.what))); assert.equal(c.polish, true);
});
test('answers of another client are refused', () => {
  const x = practice(); x.client = 'Someone Else'; x.project_key = 'other'; x.pack = 'FOD'; x.consent = { agreed: false };
  assert.equal(W.answerStops(db.project(id), x).length, 4); assert.equal(bank.practice.expected.length, 12);
});
