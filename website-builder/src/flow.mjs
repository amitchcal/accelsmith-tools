// What happens when something arrives: a PDF, files, a reply from an AI. The screens and the public form both use this.
import sharp from 'sharp';
import { addFile, changeProject, file, fileBytes, files, now, project, removeFile, saveFile, setting } from './db.mjs';
import { questions } from './bank.mjs';
import { textOf } from './facts.mjs';
import { readAnswers, ReadError } from './pdf/read.mjs';
import { correctionPrompt } from './textchecks.mjs';
import * as W from './work.mjs';
import { paidCall, start } from './auto.mjs';

/* ---------- answers ---------- */
/** Returns { said, list, bad } to show, and { look: true } when a person must go through the answers. */
export async function receive(id, name, bytes) {
  const p = project(id); let r;
  try { r = await readAnswers(bytes, W.formOf(p)); } catch (e) { if (e instanceof ReadError) return { bad: true, said: `${name}: ${e.message}`, list: [e.todo] }; throw e; }
  if (r.way === 'scan') { const f = keepPdf(id, name, bytes); changeProject(id, (d) => { d.incoming = { file: f, name, way: 'scan', reason: r.reason, at: now(), answers: null }; }); return { look: true, said: `${name} is a scan or a photograph. The app cannot read it surely. Please type the answers beside the PDF.`, list: [] }; }
  const stops = W.answerStops(p, r.answers).filter((s) => r.way === 'exact' || !/agreement/.test(s));
  if (stops.length) return { bad: true, said: `${name} was not taken.`, list: stops };
  const f = keepPdf(id, name, bytes), old = !!W.factsOf(id);
  const at = { file: f, name, way: r.way, reason: r.reason, checksum: r.checksum || '', code: r.code || '', answers: r.answers, at: now() };
  if (r.way === 'exact' && !old) { takeIncoming(id, at); return { said: `The answers of ${r.answers.client} have been read exactly. Form code ${r.code}. ${count(r.answers)} answers.`, list: [] }; }
  changeProject(id, (d) => { d.incoming = at; });
  return r.way === 'exact' ? { said: 'A later PDF of this client has come in. Compare the two and choose.', list: [], compare: true }
    : { look: true, said: `${name} was read from its text (${r.reason}). Please look through every answer beside the PDF before you go on.`, list: ['Better: ask the client to press Download again and to send that file, not a print, a scan or a screenshot.'] };
}
const keepPdf = (id, name, bytes) => addFile(id, 'answers', name, bytes);
export const count = (a) => Object.values(a.answers).filter((x) => textOf(null, x.value, x.note) || x.draft).length;
export function takeIncoming(id, at = project(id).data.incoming) {
  if (!at?.answers) throw new Error('There are no new answers to take.');
  W.takeAnswers(id, { ...at, reason: at.reason }); changeProject(id, (d) => { delete d.incoming; }); W.done(id, 2);
}
/** Which questions differ between the answers in use and those that came in. */
export function differences(id) {
  const p = project(id), a = W.answersOf(id)?.answers || {}, b = p.data.incoming?.answers?.answers || {}, qs = questions(W.formOf(p)), out = [];
  for (const q of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = textOf(qs.get(q), a[q]?.value ?? '', a[q]?.note), y = textOf(qs.get(q), b[q]?.value ?? '', b[q]?.note); if (x !== y) out.push({ id: q, label: qs.get(q)?.label || 'Not recognised', before: x, after: y }); }
  return out;
}
/** Typed by the owner: beside a PDF, or on a call. */
export function takeTyped(id, body) {
  const p = project(id), inc = p.data.incoming, base = inc?.answers || {};
  if (!base.consent?.agreed && !p.data.agreement?.date) throw new Error('First note at the top of this page how the client agreed to the use of the answers.');
  const answers = {}; for (const [k, v] of Object.entries(body.answers || {})) if (/^[A-Z]{1,3}\d{1,3}$/.test(k) && v && typeof v === 'object') answers[k] = v;
  W.takeAnswers(id, { way: inc?.way || 'typed', reason: inc?.reason || 'typed by you', answers: { contract: 'client-answers/1.0', form_version: W.formOf(p).form_version, pack: p.data.pack, project_key: p.key, client: p.data.client, language: 'en-IN', completed_at: now(), consent: base.consent?.agreed ? base.consent : { agreed: true, at: p.data.agreement.date, note: p.data.agreement.note }, answers, files_listed: Array.isArray(body.files_listed) ? body.files_listed.slice(0, 100).map(String) : [] } });
  changeProject(id, (d) => { delete d.incoming; }); W.done(id, 2); W.markLooked(id);
}

/* ---------- pictures, logos, documents ---------- */
export async function takeFile(id, name, bytes) {
  if (files(id).some((f) => f.name === name && f.size === bytes.length)) return `${name} is already here.`;
  const ext = name.split('.').pop().toLowerCase();
  if (['jpg', 'jpeg', 'png', 'webp', 'svg', 'gif', 'avif', 'tif', 'tiff', 'heic', 'heif'].includes(ext)) {
    try { await sharp(bytes, { density: 72 }).resize(40, 40, { fit: 'inside' }).toBuffer(); } catch { return `${name} cannot be read as a picture. Ask the client for a JPG or PNG.`; }
    const kind = /logo/i.test(name) || ext === 'svg' ? 'logo' : 'picture'; let n = name, k = 1; while (files(id).some((f) => f.name === n)) n = name.replace(/(\.[^.]+)?$/, `-${++k}$1`);
    const f = addFile(id, kind, n, bytes, { shows: kind === 'logo' ? 'the logo' : '', who: kind === 'logo' ? 'nobody' : '', permission: '' });
    if (kind === 'logo') await W.noteLogoColours(id, bytes); after(id); void f; return '';
  }
  addFile(id, 'document', name, bytes, { shows: '', who: '', permission: '' }); after(id); return '';
}
const after = (id) => { if (W.factsOf(id)) { fileQuestions(id); W.changed(id, 5, 'files were added or changed'); } };
/** Questions about files that have arrived are closed, or name only what is still missing. */
export function fileQuestions(id) {
  const got = files(id), names = new Set(got.map((f) => f.name.toLowerCase())), shown = got.map((f) => `${f.name} ${f.data.shows || ''} ${f.data.who || ''}`.toLowerCase()).join(' '), at = now().slice(0, 10);
  W.editFacts(id, (s) => { for (const q of s.followups.filter((x) => x.state === 'open')) {
    if (q.key.startsWith('photo-') && shown.includes(q.key.slice(6).toLowerCase())) Object.assign(q, { state: 'answered', reply: 'The photograph has arrived.', at });
    if (q.key === 'files') { const miss = (W.answersOf(id)?.files_listed || []).filter((n) => !names.has(n.toLowerCase())); if (miss.length) q.question = `You listed these files, but they have not reached us: ${miss.join(', ')}. Could you send them?`; else Object.assign(q, { state: 'answered', reply: 'All files have arrived.', at }); }
  } }, 'files were changed');
}
export async function straighten(id, fid, angle) {
  const { paperLogo } = await import('./site/art.mjs'), f = file(id, fid), out = await paperLogo(fileBytes(f), angle);
  const old = files(id, 'logo').find((x) => x.data.from === fid); if (old) removeFile(id, old.id);
  addFile(id, 'logo', `${f.name.replace(/\.[^.]+$/, '')}-straight.png`, out, { shows: 'the logo, cut out and straightened from a photograph of paper', who: 'nobody', permission: f.data.permission, from: fid });
  f.data.paper = true; f.data.permission = 'no'; saveFile(f); await W.noteLogoColours(id, out);
}

/* ---------- a reply from an AI: the same for pasted and for automatic ---------- */
export const TASKS = { facts: { step: 3, name: 'Reading the answers' }, plan: { step: 4, name: 'Making the plan' }, content: { step: 5, name: 'Writing the site' } };
const setRun = (id, task, v) => changeProject(id, (d) => { d.run = { ...(d.run || {}) }; if (v) d.run[task] = v; else delete d.run[task]; });
/** Returns { ok, notes } or { ok: false, faults }. A reply with faults is kept beside the list, so that nothing has to be pasted twice. */
export function takeReply(id, task, text) {
  const fail = (faults) => { setRun(id, task, { text: String(text).slice(0, 400000), faults, correction: correctionPrompt(faults) }); return { ok: false, faults }; };
  try {
    if (task === 'facts') { const dropped = W.acceptReading(id, text); setRun(id, task); changeProject(id, (d) => { d.read_at = now(); }); return { ok: true, notes: dropped }; }
    if (task === 'plan') { const r = W.acceptPlan(id, text); if (r.faults.length) return fail(r.faults); setRun(id, task); return { ok: true, notes: [] }; }
    const r = W.acceptContent(id, text); if (r.faults.length) return fail(r.faults);
    const errors = r.checks.filter((c) => c.level === 'error').map((c) => ({ page: c.page, section: c.section, message: c.message }));
    if (errors.length) { fail(errors); return { ok: true, notes: r.notes, open: errors.length }; }
    setRun(id, task); return { ok: true, notes: r.notes };
  } catch (e) { if (e instanceof TypeError) { console.error(e); return fail(['The reply does not have the agreed form. Ask for the JSON object again.']); } return fail([e.message]); }
}
export function autoRun(id, task, { correct = false } = {}) {
  const old = project(id).data.run?.[task], messages = [{ role: 'user', content: W.promptFor(id, task) }];
  if (correct && old?.text) messages.push({ role: 'assistant', content: old.text }, { role: 'user', content: old.correction });
  return start(id, TASKS[task].name, async (tell) => {
    let r = takeReply(id, task, await paidCall(id, task, messages));
    if (!r.ok) throw new Error('The reply has faults. They are listed below.');
    if (project(id).data.straight && task !== 'facts') await onward(id, tell);
    void r;
  });
}
/** "Run straight through": goes on until a person is needed. Returns the step to show. */
export async function onward(id, tell = () => {}) {
  const p = project(id), way = setting('run_way');
  if (!p.data.straight || !p.data.done[3]) return p.data.step;
  if (way === 'own') { tell('Placing the client’s own words'); W.ownWords(id); await W.makeBuild(id, 'Run straight through'); W.reach(id, 6); return 6; }
  if (!W.planOf(id) || p.data.stale[4]) { if (way !== 'automatic') { W.reach(id, 4); return 4; } tell('Making the plan'); const r = takeReply(id, 'plan', await paidCall(id, 'plan', [{ role: 'user', content: W.promptFor(id, 'plan') }])); if (!r.ok) { W.reach(id, 4); throw new Error('The plan has faults. Open step 4.'); } W.clearStale(id, 4); }
  if (!W.contentOf(id) || project(id).data.stale[5]) { W.reach(id, 5); if (way !== 'automatic') return 5; tell('Writing the site'); const r = takeReply(id, 'content', await paidCall(id, 'content', [{ role: 'user', content: W.promptFor(id, 'content') }])); if (!r.ok) throw new Error('The text has faults. Open step 5.'); W.clearStale(id, 5); }
  if (W.contentFaults(id).some((f) => f.level === 'error')) { W.reach(id, 5); return 5; }
  tell('Building the site'); await W.makeBuild(id, 'Run straight through'); W.reach(id, 6); return 6;
}
