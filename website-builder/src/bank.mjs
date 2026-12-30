// The question bank and how a form is put together from it (WB-0101 to WB-0109).
import fs from 'node:fs';
import path from 'node:path';
import { ASSETS } from './config.mjs';
import { setting, setSetting } from './db.mjs';

export const BANK = JSON.parse(fs.readFileSync(path.join(ASSETS, 'data', 'question-bank.json'), 'utf8'));
const TYPES = ['short', 'long', 'one', 'many', 'group'];

/** The six packs of the bank plus the packs the owner added. */
export const packs = () => [...BANK.packs, ...(setting('packs') || [])];
export const pack = (id) => packs().find((p) => p.id === id);
export const PREVIOUS_IDS = () => new Set([...BANK.sections.flatMap((s) => s.q.map((q) => q.id)), ...packs().flatMap((p) => p.questions.map((q) => q.id))]);

/**
 * options: { off: ['A7'], lines: {B2:'…'}, known: {A6: value}, extra: [{label, type, hint}] }
 */
export function composeForm(packId, options = {}) {
  const p = pack(packId);
  if (!p) throw new Error(`There is no form for "${packId}".`);
  const off = new Set([...(p.hide || []), ...(options.off || [])]);
  const change = (q) => {
    const out = { ...q, ...((p.core_changes || {})[q.id] || {}) };
    if (options.lines?.[q.id]) out.line = options.lines[q.id];
    return out;
  };
  const sections = [];
  for (const s of BANK.sections) {
    sections.push({ id: s.id, title: s.title, intro: s.intro, q: s.q.filter((q) => !off.has(q.id)).map(change) });
    if (s.id === 'C') {
      sections.push({ id: p.id, title: `About your ${p.name.split(/[:,]/)[0].toLowerCase()}`, intro: 'Questions that only matter in your line of work.',
        q: p.questions.filter((q) => !off.has(q.id)).map(change) });
    }
  }
  const extra = (options.extra || []).slice(0, 10).map((e, i) => ({ id: `X${i + 1}`, type: e.type || 'long', label: e.label, hint: e.hint || '' }));
  if (extra.length) sections.push({ id: 'X', title: 'A few more questions', intro: 'Only for you.', q: extra });
  return { form_version: BANK.version.split('.').slice(0, 2).join('.'), pack: p.id, pack_name: p.name, sections: sections.filter((s) => s.q.length) };
}

export const questions = (form) => new Map(form.sections.flatMap((s) => s.q.map((q) => [q.id, q])));

/** Questions that must have an answer (or a ticked draft box) before a site can be planned. */
export function neededToStart(form) {
  const q = questions(form);
  const core = BANK.needed_to_start.filter((id) => q.has(id) && q.get(id).must !== 0);
  const own = pack(form.pack).questions.filter((x) => x.must && q.has(x.id)).map((x) => x.id);
  return [...core, ...own];
}

export const isEmpty = (v) => v == null || v === '' || (Array.isArray(v) && (!v.length || v.every((x) => (typeof x === 'object' ? Object.values(x || {}).every((y) => !y) : !x))));
export const isAnswered = (a) => !!a && (!isEmpty(a.value) || !!a.draft);

/* ---------- a form for a new industry ---------- */
export function newPackPrompt(industry) {
  const sample = BANK.packs.find((p) => p.id === 'SAL');
  const taken = packs().map((p) => p.id).concat(BANK.sections.map((s) => s.id), ['X']);
  return `You write the question pack for a client form. The form collects facts for the website of a small business in India.
INDUSTRY: ${industry}

Return one JSON object and nothing else, in exactly the format of SAMPLE.
RULES
1. "id" is a new prefix of three capital letters. These are taken: ${taken.join(', ')}.
2. "questions" holds 6 to 12 questions. Their IDs are the prefix and a number, from 1 upwards without a gap.
3. "type" is short, long, one, many or group. "one" and "many" need "opts". "group" needs "item", "add" and "fields", and each field has "id", "label" and "type" (short or long).
4. "must": 1 marks an essential question. Use it for five at most.
5. "core_changes" gives new wording (label, hint, nudge) for core questions where this industry needs it. "hide" lists core questions that make no sense here. Core IDs: ${BANK.sections.map((s) => s.q.map((q) => `${q.id} ${q.label}`).join('; ')).join('; ')}
6. "schema_type" is a schema.org type under LocalBusiness that fits, or "LocalBusiness".
7. "suggested_pages" lists 5 to 9 page names. "picture_ideas" lists two simple visual ideas from the trade.
8. "client_must_confirm" lists what the client must confirm before launch: prices, licences, claims this trade may not make.
9. Plain words. Ask only for facts a client knows. Never ask for a password, PAN, Aadhaar, card or bank number.
10. If the trade has rules on advertising in India, add "legal_note" in one sentence and "legal_source" with the web address where you read it. If you are not sure, leave both out.

SAMPLE
${JSON.stringify({ ...sample, questions: sample.questions.slice(0, 5) }, null, 1)}`;
}

/** Returns a list of faults in plain words. Empty = the pack can be used. */
export function checkPack(p) {
  const f = [];
  if (!p || typeof p !== 'object') return ['The reply holds no pack.'];
  if (!/^[A-Z]{3}$/.test(p.id || '')) f.push('"id" must be three capital letters.');
  if (packs().some((x) => x.id === p.id)) f.push(`The prefix ${p.id} is already used by another form.`);
  for (const k of ['name', 'schema_type']) if (!p[k] || typeof p[k] !== 'string') f.push(`"${k}" is missing.`);
  if (!/^[A-Za-z]+$/.test(p.schema_type || '')) f.push('"schema_type" must be one word.');
  for (const k of ['hide', 'suggested_pages', 'client_must_confirm']) if (!Array.isArray(p[k])) f.push(`"${k}" must be a list.`);
  if (typeof p.core_changes !== 'object' || Array.isArray(p.core_changes) || !p.core_changes) f.push('"core_changes" is missing.');
  const core = new Set(BANK.sections.flatMap((s) => s.q.map((q) => q.id)));
  for (const id of Array.isArray(p.hide) ? p.hide : []) if (!core.has(id)) f.push(`"hide" names ${id}, which is not a core question.`);
  for (const id of Object.keys(p.core_changes || {})) {
    if (!core.has(id)) f.push(`"core_changes" names ${id}, which is not a core question.`);
    const extra = Object.keys(p.core_changes[id] || {}).filter((k) => !['label', 'hint', 'nudge', 'must', 'ph'].includes(k));
    if (extra.length) f.push(`"core_changes" for ${id} may not change ${extra.join(', ')}.`);
  }
  const qs = Array.isArray(p.questions) ? p.questions : [];
  if (qs.length < 6 || qs.length > 12) f.push(`There must be 6 to 12 questions. This pack has ${qs.length}.`);
  qs.forEach((q, i) => {
    const n = `Question ${i + 1}`;
    if (q.id !== `${p.id}${i + 1}`) f.push(`${n} must have the ID ${p.id}${i + 1}.`);
    if (!q.label) f.push(`${n} has no text.`);
    if (!TYPES.includes(q.type)) f.push(`${n} has an unknown type.`);
    if (['one', 'many'].includes(q.type) && !(Array.isArray(q.opts) && q.opts.length > 1)) f.push(`${n} needs at least two choices in "opts".`);
    if (q.type === 'group' && !(Array.isArray(q.fields) && q.fields.length && q.fields.every((x) => /^[a-z]+$/.test(x.id || '') && x.label && ['short', 'long'].includes(x.type)))) f.push(`${n} needs "fields", each with id, label and type.`);
    if (/password|aadhaar|\bpan\b|card number|bank account/i.test(`${q.label} ${q.hint || ''}`)) f.push(`${n} asks for something a form must never ask for.`);
  });
  return f;
}
export function savePack(p) {
  const f = checkPack(p);
  if (f.length) throw new Error(f.join(' '));
  setSetting('packs', [...(setting('packs') || []), p]);
}
