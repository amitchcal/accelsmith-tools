// Reads the client's PDF back. First choice: the attached file. Second: the text, split at the question numbers. Third: a person types it.
import { pack, questions, BANK } from '../bank.mjs';
import { sha256 } from './tools.mjs';

const CONTRACT = 'client-answers/1.0';
export class ReadError extends Error { constructor(code, message, todo) { super(message); this.code = code; this.todo = todo; } }

/** Returns { way: 'exact' | 'text' | 'scan', reason, answers, checksum, code, pages } or throws a ReadError in plain words. */
export async function readAnswers(bytes, form) {
  const buf = Buffer.from(bytes);
  if (!buf.length) throw new ReadError('empty', 'This file is empty.', 'Ask the client to press Download again and send the new file.');
  const head = buf.subarray(0, 1024).toString('latin1');
  if (/^\s*(\uFEFF|ï»¿)?\s*\{/.test(head)) return fromJson(buf, { way: 'exact', reason: 'the answers file itself' });
  if (!head.includes('%PDF-')) throw new ReadError('not_pdf', 'This is not a PDF.', 'Drop the PDF that the client downloaded at the end of the form.');

  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true, verbosity: 0 }).promise;
  } catch (e) {
    if (e.name === 'PasswordException') throw new ReadError('locked', 'This PDF is locked with a password.', 'Ask the client for a copy without a password. Never type a client’s password into this app.');
    throw new ReadError('broken', 'This PDF cannot be opened.', 'Ask the client to press Download again and send the new file.');
  }
  try {
    const meta = await doc.getMetadata().catch(() => ({ info: {} }));
    const want = /client-answers\/(\S+) sha256=([0-9a-f]{64})/.exec(meta.info?.Subject || '');
    if (want && `client-answers/${want[1]}` !== CONTRACT) throw new ReadError('version', `This form is of version ${want[1]}, which this app does not know.`, 'Send the client the form again from this app.');
    let content = null;
    const list = (await doc.getAttachments().catch(() => null)) || {};
    const entries = list instanceof Map ? [...list.entries()] : Object.entries(list);
    for (const [id, a] of entries) {
      if ((a?.filename || a?.rawFilename || id) !== 'client-answers.json') continue;
      content = a.content || (doc.getAttachmentContent ? await doc.getAttachmentContent(id).catch(() => null) : null);
      content = content?.content || content;
    }
    if (content && want && sha256(content) === want[2]) return { ...fromJson(Buffer.from(content), { way: 'exact', reason: 'the attached file, checksum correct' }), pages: doc.numPages };
    const text = await fromText(doc, form);
    const reason = content || want ? 'changed or damaged' : 'text only';
    if (!text) return { way: 'scan', reason: 'a scan or photograph', answers: null, pages: doc.numPages };
    return { way: 'text', reason, answers: text, checksum: null, code: text.form_code || null, pages: doc.numPages };
  } finally { await doc.destroy?.().catch?.(() => {}); }
}

function fromJson(buf, how) {
  let a;
  try { a = JSON.parse(buf.toString('utf8').replace(/^\uFEFF/, '')); } catch { throw new ReadError('broken', 'The answers in this file cannot be read.', 'Ask the client to press Download again and send the new file.'); }
  if (a?.contract !== CONTRACT) throw new ReadError('version', 'This file is not an answers file of a known version.', 'Send the client the form again from this app.');
  if (typeof a.answers !== 'object' || !a.answers) throw new ReadError('broken', 'This answers file holds no answers.', 'Ask the client to finish the form and send the new file.');
  const checksum = sha256(new Uint8Array(buf));
  return { ...how, answers: tidy(a), checksum, code: checksum.slice(0, 8) };
}
/** Keeps only the parts we know, as plain text. Nothing in an answer can become code or an instruction. */
function tidy(a) {
  const str = (v, n = 20000) => (v == null ? '' : String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n));
  const out = {};
  for (const [id, x] of Object.entries(a.answers).slice(0, 400)) {
    if (!/^[A-Z]{1,3}\d{1,3}$/.test(id) || !x || typeof x !== 'object') continue;
    const v = Array.isArray(x.value)
      ? x.value.slice(0, 200).map((i) => (i && typeof i === 'object' ? Object.fromEntries(Object.entries(i).filter(([k]) => /^[a-z]+$/.test(k)).map(([k, t]) => [k, str(t)])) : str(i)))
      : str(x.value);
    out[id] = { value: v };
    if (x.note) out[id].note = str(x.note);
    if (x.draft) out[id].draft = true;
    if (['unchanged', 'changed'].includes(x.known)) out[id].known = x.known;
  }
  return { contract: CONTRACT, form_version: str(a.form_version, 10), pack: str(a.pack, 3), project_key: str(a.project_key, 80), client: str(a.client, 200), language: str(a.language, 20) || 'en-IN',
    completed_at: str(a.completed_at, 40), consent: { agreed: a.consent?.agreed === true, at: str(a.consent?.at, 40) }, answers: out, files_listed: (Array.isArray(a.files_listed) ? a.files_listed : []).slice(0, 100).map((x) => str(x, 200)) };
}

/* ---------- reading the text ---------- */
async function lines(doc) {
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n), h = page.view[3] - page.view[1], text = await page.getTextContent();
    const items = text.items.filter((i) => i.str?.trim()).map((i) => ({ t: i.str, x: i.transform[4], y: i.transform[5], size: Math.hypot(i.transform[2], i.transform[3]), w: i.width }));
    items.sort((a, b) => (Math.abs(a.y - b.y) > 2 ? b.y - a.y : a.x - b.x));
    let cur = null;
    for (const i of items) {
      if (i.y < h * 0.05) continue; // the footer with the page number
      if (cur && Math.abs(cur.y - i.y) <= 2) { cur.t += (i.x - cur.end > i.size * 0.12 && !cur.t.endsWith(' ') ? ' ' : '') + i.t; cur.end = i.x + i.w; } else { cur = { t: i.t, y: i.y, size: i.size, end: i.x + i.w, page: n }; out.push(cur); }
    }
  }
  return out;
}
const flat = (s) => s.replace(/\s+/g, '').toLowerCase();

async function fromText(doc, form) {
  const all = await lines(doc);
  if (all.reduce((a, l) => a + l.t.length, 0) < 60) return null;
  const labels = new Map(), types = questions(form);
  for (const [id, q] of types) { labels.set(id, q.label); for (const f of q.fields || []) labels.set(`${id}.${f.id}`, f.label); }
  const titles = new Set([...form.sections.map((s) => flat(s.title)), ...BANK.sections.map((s) => flat(s.title))]);
  const found = [];
  let cur = null, tail = [];
  for (const l of all) {
    const m = /^\[([A-Z]{1,3}\d{1,3})(?:\.(\d+)\.([a-z]+))?\]\s*(.*)$/.exec(l.t.trim());
    if (m) { cur = { id: m[1], n: m[2] ? Number(m[2]) : 0, field: m[3] || '', lines: [{ ...l, t: m[4] }] }; found.push(cur); continue; }
    if (l.size > 12.4 && (titles.has(flat(l.t)) || /^(Questions without an answer|About this file)$/.test(l.t.trim()))) { cur = null; tail = /About/.test(l.t) ? [] : tail; continue; }
    if (cur) cur.lines.push(l); else tail.push(l.t);
  }
  if (!found.length) return null;
  const end = all.map((l) => l.t).join('\n');
  const answers = {};
  for (const e of found) {
    const label = flat(labels.get(e.field ? `${e.id}.${e.field}` : e.id) || '');
    let i = 0, seen = '';
    if (label) while (i < e.lines.length && seen.length < label.length && label.startsWith(seen + flat(e.lines[i].t))) seen += flat(e.lines[i++].t);
    if (label && seen !== label) i = 1;
    if (!label) i = 1;
    let text = '', prev = null;
    for (const l of e.lines.slice(i)) {
      text += !prev ? l.t : prev.page === l.page && prev.y - l.y > l.size * 1.75 ? `\n${l.t}` : /^(• |Note: |\((From our call|Please draft))/.test(l.t) ? `\n${l.t}` : ` ${l.t}`;
      prev = l;
    }
    const a = (answers[e.id] ||= { value: '' });
    text = text.replace(/\n?\(From our call(, changed by the client)?\)\s*$/, (x, c) => { a.known = c ? 'changed' : 'unchanged'; return ''; });
    text = text.replace(/\n?Note: ([\s\S]*)$/, (x, n) => { a.note = n.trim(); return ''; });
    text = text.replace(/\n?\(Please draft this for me\)\s*$/, () => { a.draft = true; return ''; }).trim();
    if (/\(picture\)/.test(text)) a.typing_needed = true;
    if (e.field) {
      if (!Array.isArray(a.value)) a.value = [];
      while (a.value.length < e.n) a.value.push({});
      a.value[e.n - 1][e.field] = text;
    } else if (types.get(e.id)?.type === 'many' || /^• /.test(text)) a.value = text.split(/(?:^|\s)• /).map((s) => s.trim()).filter(Boolean);
    else if (text || !Array.isArray(a.value)) a.value = Array.isArray(a.value) ? a.value : text;
  }
  const line = (re) => (re.exec(end) || [])[1]?.trim() || '';
  const packId = line(/^Form: ([A-Z]{3})\b/m);
  return { contract: CONTRACT, form_version: line(/^Form: [A-Z]{3} (\S+)/m), pack: pack(packId) ? packId : '', project_key: line(/^Project: (\S+)/m), client: (all[0]?.t || '').trim(), language: 'en-IN', completed_at: '',
    consent: { agreed: /^Agreement given: /m.test(end), at: line(/^Agreement given: (\S+)/m) }, answers, files_listed: line(/^Files the client will send: (.+)$/m).split(/,\s*/).filter(Boolean), form_code: line(/^Form code: ([0-9a-f]{8})/m) };
}
