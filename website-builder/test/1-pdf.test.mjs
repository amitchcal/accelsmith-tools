import './helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { practice } from './helpers.mjs';
const { composeForm, packs, BANK, neededToStart, checkPack, savePack, pack } = await import('../src/bank.mjs');
const { makeAnswersPdf, sha256 } = await import('../src/pdf/tools.mjs');
const { readAnswers } = await import('../src/pdf/read.mjs');

const form = composeForm('SAL');
const a = practice();
const made = await makeAnswersPdf({ answers: a, form, owner: 'AccelSmith' });
if (process.env.KEEP) fs.writeFileSync(process.env.KEEP, made.pdf);

test('the checksum is a real SHA-256', () => {
  for (const s of ['', 'abc', 'x'.repeat(63), 'y'.repeat(64), '₹ বাংলা '.repeat(99)]) {
    const b = new TextEncoder().encode(s);
    assert.equal(sha256(b), createHash('sha256').update(b).digest('hex'));
  }
});
test('every industry has a form without hidden questions and without double IDs', () => {
  for (const p of packs()) {
    const f = composeForm(p.id), ids = f.sections.flatMap((s) => s.q.map((q) => q.id));
    assert.equal(new Set(ids).size, ids.length);
    for (const h of p.hide) assert.ok(!ids.includes(h));
    assert.equal(ids.length, 52 - p.hide.length + p.questions.length);
    assert.equal(f.sections[f.sections.findIndex((s) => s.id === 'C') + 1].id, p.id);
    assert.ok(neededToStart(f).every((id) => ids.includes(id)));
  }
  assert.ok(!neededToStart(composeForm('FOD')).includes('D1'), 'D1 is optional for food');
});
test('PDF goes out and comes back with the same checksum, ₹ and বাংলা unchanged (PT-11)', async () => {
  const r = await readAnswers(made.pdf, form);
  assert.equal(r.way, 'exact');
  assert.equal(r.checksum, made.checksum);
  assert.deepEqual(r.answers.answers, a.answers);
  assert.equal(r.answers.answers.SAL1.value[2].price, 'from ₹18,000');
  assert.equal(r.answers.answers.F6.value, 'English now. বাংলা later.');
});
test('a PDF printed again is "text only" and its text is still split at the question IDs', async (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'p-')), one = path.join(d, 'a.pdf'), two = path.join(d, 'b.pdf');
  fs.writeFileSync(one, made.pdf);
  try { execFileSync('pdftocairo', ['-pdf', one, two]); } catch { return t.skip('pdftocairo is not on this computer'); }
  const r = await readAnswers(fs.readFileSync(two), form);
  assert.equal(r.way, 'text');
  const got = r.answers.answers;
  for (const id of ['A2', 'A3', 'A4', 'B3', 'E2', 'J9', 'C5', 'B6', 'SAL11']) assert.equal(got[id].value, a.answers[id].value, id);
  assert.deepEqual(got.SAL2.value, a.answers.SAL2.value);
  assert.deepEqual(got.F1.value, a.answers.F1.value);
  assert.equal(got.C5.note, a.answers.C5.note);
  assert.equal(got.A5.draft, true);
  assert.equal(got.A6.known, 'unchanged');
  assert.equal(got.C1.value.length, 3);
  assert.equal(got.C1.value[1].eg, a.answers.C1.value[1].eg);
  assert.equal(got.SAL1.value[1].price, 'from ₹1,800');
  assert.equal(got.F6.typing_needed, true, 'the Bengali answer must be typed');
  assert.equal(r.answers.project_key, 'kumudini-lane-salon');
  assert.equal(r.answers.consent.agreed, true);
  assert.equal(r.code, made.code);
});
test('a changed attachment is noticed', async () => {
  const bytes = Buffer.from(made.pdf), hex = Buffer.from(made.checksum).toString('latin1');
  // change the checksum in the subject, as damage would
  const { PDFDocument } = await import('pdf-lib');
  const d = await PDFDocument.load(bytes); d.setSubject(`client-answers/1.0 sha256=${'0'.repeat(64)}`);
  const r = await readAnswers(await d.save(), form);
  assert.equal(r.way, 'text'); assert.equal(r.reason, 'changed or damaged'); assert.ok(hex);
});
test('files that cannot be used stop with a plain message', async () => {
  const { PDFDocument } = await import('pdf-lib');
  await assert.rejects(readAnswers(Buffer.alloc(0), form), { code: 'empty' });
  await assert.rejects(readAnswers(Buffer.from('hello'), form), { code: 'not_pdf' });
  await assert.rejects(readAnswers(Buffer.from('%PDF-1.7 broken'), form), { code: 'broken' });
  const d = await PDFDocument.load(made.pdf); d.setSubject(`client-answers/9.0 sha256=${'0'.repeat(64)}`);
  await assert.rejects(readAnswers(await d.save(), form), { code: 'version' });
  const blank = await PDFDocument.create(); blank.addPage();
  assert.equal((await readAnswers(await blank.save(), form)).way, 'scan');
  const j = await readAnswers(Buffer.from(JSON.stringify(a)), form);
  assert.equal(j.way, 'exact');
});
test('a locked PDF is refused', async (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'l-')), one = path.join(d, 'a.pdf'), two = path.join(d, 'b.pdf');
  fs.writeFileSync(one, made.pdf);
  try { execFileSync('python3', ['-c', `import pikepdf,sys;p=pikepdf.open(sys.argv[1]);p.save(sys.argv[2],encryption=pikepdf.Encryption(user='x',owner='y'))`, one, two], { stdio: 'pipe' }); } catch { return t.skip('no tool here to lock a PDF'); }
  await assert.rejects(readAnswers(fs.readFileSync(two), form), { code: 'locked' });
});
test('a form for a new industry is checked before it is saved, and never replaces another', () => {
  const p = structuredClone(BANK.packs[0]);
  assert.ok(checkPack(p).some((x) => x.includes('already used')));
  p.id = 'DRV'; p.name = 'Driving school'; p.questions.forEach((q, i) => { q.id = `DRV${i + 1}`; });
  assert.deepEqual(checkPack(p), []);
  assert.ok(checkPack({ ...p, hide: ['Z9'] }).length);
  assert.ok(checkPack({ ...p, questions: p.questions.slice(0, 3) }).length);
  savePack(p);
  assert.equal(pack('DRV').name, 'Driving school');
  assert.throws(() => savePack(p));
});
