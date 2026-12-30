import { practice } from './helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM, VirtualConsole } from 'jsdom';
import { createCanvas } from '@napi-rs/canvas';
const { composeForm } = await import('../src/bank.mjs');
const { formPage } = await import('../src/views/form-page.mjs');
const { readAnswers } = await import('../src/pdf/read.mjs');

const form = composeForm('SAL', { known: {}, lines: { B2: 'Think of Mrs Sen, whom you told me about.' }, extra: [{ label: 'Do you sell plants too?' }], off: ['A7'] });
const base = { mode: 'client', form, client: 'Kumudini Lane Salon', project_key: 'kumudini-lane-salon', owner: 'AccelSmith', send_to: 'office@example.com', known: { A6: 'Lake Gardens, Kolkata' }, files: [], answers: {} };

/** Opens the one-file form as a phone would, without any network. */
function open(cfg, storage) {
  const errors = [], vc = new VirtualConsole(); vc.on('jsdomError', (e) => errors.push(e)); vc.on('error', (...a) => errors.push(a));
  const dom = new JSDOM(formPage(cfg, { oneFile: true }), { runScripts: 'dangerously', url: 'https://form.example/', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      const p = w;
      // jsdom has its own kinds of byte lists, so the test hands it those
      w.TextEncoder = class { encode(s) { return new w.Uint8Array(new TextEncoder().encode(s)); } }; w.TextDecoder = TextDecoder; w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {};
      w.URL.createObjectURL = (b) => { w.lastBlob = b; return 'blob:x'; }; w.URL.revokeObjectURL = () => {};
      w.HTMLCanvasElement.prototype.getContext = function () { this.real = createCanvas(10, 10); const el = this, ctx = this.real.getContext('2d'); Object.defineProperty(el, 'width', { set(v) { el.real.width = v; }, get() { return el.real.width; }, configurable: true }); Object.defineProperty(el, 'height', { set(v) { el.real.height = v; }, get() { return el.real.height; }, configurable: true }); return ctx; };
      w.HTMLCanvasElement.prototype.toBlob = function (cb) { const png = this.real.toBuffer('image/png'); cb({ arrayBuffer: async () => new p.Uint8Array(png).buffer }); };
      if (storage) for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, v);
    } });
  const d = dom.window.document;
  return { w: dom.window, d, errors, type(id, v) { const i = d.getElementById(id); i.value = v; i.dispatchEvent(new dom.window.Event('input', { bubbles: true })); },
    tick(id) { d.getElementById(id).click(); }, press(t) { const b = [...d.querySelectorAll('button')].find((x) => x.textContent === t); assert.ok(b, `button ${t}`); b.click(); } };
}

test('the form asks one section per screen, keeps every keystroke, and lists the open essential questions', () => {
  const p = open(base);
  assert.equal(p.d.querySelector('h1').textContent, 'Your company');
  assert.equal(p.d.getElementById('q-A7'), null, 'A7 is switched off');
  p.type('A2', 'Kumudini Lane Salon'); p.type('A3', 'We cut hair.');
  assert.match(p.d.getElementById('A3-n').textContent, /What changes for a customer/);
  assert.ok(p.d.getElementById('q-A6').textContent.includes('From our call'));
  p.type('A6', 'Lake Gardens and Jodhpur Park');
  p.press('Next');
  assert.equal(p.d.querySelector('h1').textContent, 'Your customers');
  assert.ok(p.d.getElementById('q-B2').textContent.includes('Mrs Sen'));
  const kept = { ...p.w.localStorage }, key = Object.keys(kept)[0];
  const again = open(base, { [key]: p.w.localStorage.getItem(key) });
  assert.equal(again.d.querySelector('h1').textContent, 'Your customers', 'a closed page comes back where it was');
  again.press('Back');
  assert.equal(again.d.getElementById('A2').value, 'Kumudini Lane Salon');
  again.d.querySelectorAll('.steps button')[form.sections.length].click();
  const openOnes = [...again.d.querySelectorAll('.open button')].map((b) => b.textContent);
  assert.ok(openOnes.length > 15 && !openOnes.some((t) => t.startsWith('Exact company name')));
  assert.deepEqual([...p.errors, ...again.errors], []);
});

test('the one-file form makes a PDF without internet, and the app reads it back exactly', async () => {
  const a = practice(), known = { A6: a.answers.A6.value };
  const start = structuredClone(a.answers); delete start.ZZ9; delete start.A6;
  const p = open({ ...base, form: composeForm('SAL'), known, answers: start, files: a.files_listed });
  p.d.querySelectorAll('.steps button')[composeForm('SAL').sections.length].click();
  const dl = [...p.d.querySelectorAll('button')].find((b) => b.textContent.startsWith('Download'));
  assert.equal(dl.disabled, true, 'no PDF before the client agrees');
  p.tick('agree'); assert.equal(dl.disabled, false);
  const made = await p.w.makeClientPdf();
  if (process.env.KEEP) fs.writeFileSync(process.env.KEEP, Buffer.from(made.pdf));
  const r = await readAnswers(Buffer.from(made.pdf), composeForm('SAL'));
  assert.equal(r.way, 'exact'); assert.equal(r.code, made.code);
  assert.equal(r.answers.consent.agreed, true); assert.match(r.answers.consent.at, /\+05:30$/);
  assert.equal(r.answers.answers.A6.known, 'unchanged');
  assert.equal(r.answers.answers.F6.value, 'English now. বাংলা later.');
  const strip = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([, y]) => y)) : x)) : v);
  for (const id of Object.keys(start)) assert.deepEqual(strip(r.answers.answers[id].value), strip(start[id].value), id);
  assert.deepEqual(p.errors, []);
});

test('all six industries draw every question without an error', () => {
  for (const id of ['SAL', 'REA', 'INT', 'CON', 'FOD', 'GEN']) {
    const f = composeForm(id), p = open({ ...base, form: f });
    let n = 0;
    f.sections.forEach((s, i) => { p.d.querySelectorAll('.steps button')[i].click(); n += p.d.querySelectorAll('.q').length; for (const x of p.d.querySelectorAll('input:not([type=file]),textarea')) assert.ok(p.d.querySelector(`label[for="${x.id}"]`), `${x.id} has a label`); });
    assert.equal(n, f.sections.reduce((a, s) => a + s.q.length, 0)); assert.deepEqual(p.errors, []);
  }
});
