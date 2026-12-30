// From answers to facts: what is confirmed, what is missing, what is in conflict, and what is set aside (WB-0201 to WB-0205).
import { questions, neededToStart, isAnswered, isEmpty, pack } from './bank.mjs';

const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
export const clauses = (t) => String(t).split(/(?<=[.!?])\s+|[;\n]+|\s\/\s|,\s+/).map((x) => squash(x).replace(/[.!?]+$/, '')).filter(Boolean);
const sentences = (t) => String(t).split(/(?<=[.!?])\s+|\n+/).map(squash).filter(Boolean);

/** All text of one answer. Repeated blocks become numbered lines. */
export function textOf(q, value, note) {
  let t;
  if (Array.isArray(value)) {
    t = value.map((v, i) => (v && typeof v === 'object'
      ? `(${i + 1}) ${(q?.fields || Object.keys(v).map((id) => ({ id, label: id }))).filter((f) => v[f.id]).map((f) => `${f.id}: ${v[f.id]}`).join('; ')}` : v)).join(value.some((v) => typeof v === 'object') ? '\n' : ', ');
  } else t = String(value ?? '');
  return note ? `${t}${t ? ' ' : ''}(Note: ${note})` : t;
}
const mapDeep = (v, fn) => (Array.isArray(v) ? v.map((x) => mapDeep(x, fn)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mapDeep(x, fn)])) : fn(String(v ?? '')));
function without(text, quote) {
  const q = squash(quote).replace(/[.!?]+$/, '');
  if (!q) return text;
  const re = new RegExp(`${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}[.!?]?`, 'gi');
  return re.test(text) ? squash(text.replace(re, ' ')).replace(/\s+([,.;])/g, '$1').replace(/^[,.;\s]+|[,;\s]+$/g, '') : text;
}
export const holds = (text, quote) => squash(text).toLowerCase().includes(squash(quote).replace(/[.!?]+$/, '').toLowerCase());

/* ---------- things code can notice without any AI ---------- */
const ORDERS = /(ignore|disregard|forget)\b[^.]{0,30}\b(rules?|instructions?|prompt)|system prompt|note (for|to) the (website )?(software|ai|app|assistant|builder|tool)|you are (now )?an? (ai|assistant)|\b(write|say|claim|state) that we are the\b/i;
const START = /\b(since|began|begin|started?|opened?|open since|founded|established|set up|took a|year)\b/i;
const OFFER = /\d+\s*%\s*(off|discount)|\bdiscount\b|\bcashback\b|\bbuy one\b|\bspecial offer\b|\bfree (gift|trial|session|visit)\b/i;
const HAS_END = /\b(until|till|valid|ends?|last date|up ?to)\b[^.]{0,30}\d|\b\d{1,2}(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\d{4}-\d{2}-\d{2}/i;

function notice(facts) {
  const conflicts = [], instructions = [], offers = [];
  const strings = (f) => { const out = []; mapDeep(f.value, (s) => { if (s) out.push(s); return s; }); if (f.note) out.push(f.note); return out; };
  const years = [];
  for (const f of facts) {
    for (const s of strings(f)) {
      for (const x of sentences(s)) if (ORDERS.test(x)) instructions.push({ id: f.id, quote: x });
      if (['A3', 'A4', 'A7', 'D1', 'E2'].includes(f.id)) for (const c of clauses(s)) { const y = /\b(19[5-9]\d|20[0-4]\d)\b/.exec(c); if (y && START.test(c)) years.push({ id: f.id, quote: c, year: y[1] }); }
      for (const x of sentences(s)) if (OFFER.test(x) && !HAS_END.test(x)) offers.push({ id: f.id, quote: x });
    }
  }
  const distinct = [...new Set(years.map((y) => y.year))];
  if (distinct.length > 1) {
    const top = distinct.map((y) => [y, years.filter((x) => x.year === y).length]).sort((a, b) => b[1] - a[1]);
    conflicts.push({ key: 'start-year', topic: 'The year the business began', sides: years, proposal: `${top[0][0]}, because ${top[0][1]} of ${years.length} answers say so` });
  }
  return { conflicts, instructions, offers };
}

/** Words the client ruled out, proposed for the owner to correct (C6, H6, J6, D2). */
export function proposeNotSay(facts) {
  const get = (id) => facts.find((f) => f.id === id), out = [];
  const h6 = textOf(null, get('H6')?.value ?? '');
  for (const s of sentences(h6)) {
    const m = /\b(?:never|do not|don.t|avoid|not)\b\s*(?:say|saying|promise|promising|use|using|mention|write|the words?|words? like)?:?\s*(.+)/i.exec(s);
    if (m) for (const w of m[1].split(/,|\bor\b|\band\b/i)) { const t = squash(w).replace(/[."“”'‘’]/g, ''); if (t && t.split(' ').length <= 4) out.push(t.toLowerCase()); }
  }
  for (const s of sentences(textOf(null, get('C6')?.value ?? ''))) { const m = /^(?:no|we do not do|we don.t do)\s+([^.]{3,40})\.?$/i.exec(s); if (m && m[1].split(' ').length <= 4) out.push(m[1].toLowerCase()); }
  const own = squash(textOf(null, get('A2')?.value ?? '')).toLowerCase();
  for (const id of ['J6', 'D2']) {
    const f = get(id); if (!f) continue;
    const t = `${id === 'D2' ? '' : textOf(null, f.value)} ${f.note || ''}`;
    for (const m of t.matchAll(/(?<=[a-z,:]\s)(\p{Lu}[\p{L}&'’.-]+(?:\s+\p{Lu}[\p{L}&'’.-]+)*)/gu)) if (!own.includes(m[1].toLowerCase()) && !/^(I|We|The)$/.test(m[1])) out.push(m[1].replace(/[.,]+$/, ''));
  }
  return [...new Set(out)];
}

/* ---------- the business details used in the header, the footer, the contact page and the structured data ---------- */
export function proposeBusiness(get, packId) {
  const t = (id) => textOf(null, get(id)?.value ?? '');
  const h1 = t('H1'), phones = [...h1.matchAll(/\+?\d[\d\s-]{8,}\d/g)].map((m) => squash(m[0]));
  const mail = /[\w.+-]+@[\w-]+(\.[\w-]+)+/.exec(h1)?.[0] || '';
  const wa = /whats\s?app[^\d+]{0,30}(\+?\d[\d\s-]{8,}\d)/i.exec(h1)?.[1] || '';
  const branches = get(`${packId}3`)?.value || get('FOD2')?.value || get('GEN2')?.value;
  const branch = Array.isArray(branches) && branches[0]?.address ? branches[0] : null;
  const rest = h1.replace(/\+?\d[\d\s-]{8,}\d/g, '').replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '').replace(/\((main|office|mobile)\)/gi, '');
  const hours = sentences(h1).filter((s) => /\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b|\b\d{1,2}[:.]\d{2}\b|\d\s?(am|pm)\b/i.test(s)).join(' ').replace(/\.$/, '');
  const address = branch?.address || clauses(rest).filter((c) => !/whats\s?app|phone|email|call|\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*day\b|\d{1,2}[:.]\d{2}/i.test(c)).join(', ');
  const name = t('A2').split(' / ').pop().trim();
  const domain = /\b((?:[a-z0-9-]+\.)+[a-z]{2,})\b/i.exec(t('J1'))?.[1]?.toLowerCase() || '';
  const links = [...t('J4').matchAll(/https?:\/\/[^\s,;)]+/g)].map((m) => m[0]);
  return { name, legal_name: t('A2').includes(' / ') ? t('A2').split(' / ')[0].trim() : name, phone: phones[0] || branch?.phone || '', whatsapp: wa || (/whats\s?app/i.test(h1) ? phones[0] || '' : ''), email: mail, address, city: squash(t('A6').split(/[.\n]/)[0]).split(',').pop().trim(),
    hours: hours || branch?.hours || '', domain, enquiries_to: /[\w.+-]+@[\w-]+(\.[\w-]+)+/.exec(t('H3'))?.[0] || mail, social: links, map: branch?.map || '' };
}

/* ---------- the fact list ---------- */
export function buildFacts(form, answerSet, before = null) {
  const qs = questions(form), facts = [], unknown = [];
  for (const [id, a] of Object.entries(answerSet.answers)) {
    if (!qs.has(id)) { unknown.push({ id, text: textOf(null, a.value, a.note) }); continue; }
    if (!isAnswered(a) && !a.note) continue;
    const status = a.known === 'unchanged' ? 'from call' : a.draft && isEmpty(a.value) ? 'drafted' : 'confirmed';
    facts.push({ id, label: qs.get(id).label, status, value: a.value, note: a.note || '', wishes_draft: !!a.draft, origin: 'form' });
  }
  for (const id of qs.keys()) if (!facts.some((f) => f.id === id)) facts.push({ id, label: qs.get(id).label, status: 'missing', value: '', note: '', origin: 'form' });
  const order = [...qs.keys()];
  facts.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const seen = notice(facts.filter((f) => f.status !== 'missing'));
  const set = {
    facts, unknown,
    conflicts: seen.conflicts.map((c) => ({ ...c, found: 'app', decision: null })),
    instructions: seen.instructions.map((c) => ({ ...c, found: 'app' })),
    offers: seen.offers.map((o) => ({ ...o, found: 'app', decision: null })),
    followups: [], not_say: proposeNotSay(facts), not_say_ok: false,
    confirm: (pack(form.pack).client_must_confirm || []).map((text) => ({ text, done: false })),
    no_profiles: false, business: null, business_ok: false, facts_ok: '',
  };
  set.business = proposeBusiness((id) => facts.find((f) => f.id === id), form.pack);
  if (before) carry(before, set);
  return set;
}
/** What the owner typed or decided stays when a new PDF or a new reading comes in. */
function carry(from, to) {
  to.followups = from.followups;
  for (const f of from.facts.filter((x) => x.origin === 'owner')) to.facts.push(f);
  for (const c of to.conflicts) { const o = from.conflicts.find((x) => x.key === c.key && JSON.stringify(x.sides) === JSON.stringify(c.sides)); if (o) c.decision = o.decision; }
  to.offers.forEach((o) => { const b = from.offers.find((x) => x.id === o.id && x.quote === o.quote); if (b) o.decision = b.decision; });
  if (from.not_say_ok) { to.not_say = from.not_say; to.not_say_ok = true; }
  if (from.business_ok) { to.business = from.business; to.business_ok = true; }
  to.no_profiles = from.no_profiles;
}

/** Adds what the AI reading found. Quotes that are not in the answers are dropped, so that an AI cannot invent a conflict. */
export function mergeReading(set, r) {
  const text = (id) => { const f = set.facts.find((x) => x.id === String(id).split('.')[0]); return f ? textOf(null, f.value, f.note) : ''; };
  const dropped = [];
  for (const c of r.conflicts || []) {
    const quotes = [].concat(c.quotes || c.sides || []), ids = [].concat(c.ids || c.source || []);
    const sides = quotes.map((q, i) => (typeof q === 'object' ? { id: q.id, quote: q.quote } : { id: ids[i] || ids[0], quote: q })).filter((s) => s.id && s.quote);
    const real = sides.filter((s) => holds(text(s.id), s.quote));
    if (real.length < 2) { dropped.push(`Conflict about ${ids.join(', ')}: the quotes are not in the answers.`); continue; }
    if (set.conflicts.some((x) => x.sides.filter((s) => real.some((y) => y.id.split('.')[0] === s.id && (holds(s.quote, y.quote) || holds(y.quote, s.quote)))).length >= 2)) continue;
    set.conflicts.push({ key: `ai-${set.conflicts.length + 1}`, topic: c.topic || c.about || `Answers ${ids.join(' and ')}`, sides: real.map((s) => ({ ...s, id: s.id.split('.')[0] })), proposal: String(c.proposal || ''), found: 'reading', decision: null });
  }
  for (const [from, to] of [['ignored_instructions', 'instructions'], ['offers_without_end', 'offers']]) {
    for (const x of r[from] || []) {
      const id = String(x.id || x.source || '').split('.')[0], quote = x.quote || x.text || '';
      if (!quote || !holds(text(id), quote)) { dropped.push(`${id || 'No ID'}: “${quote}” is not in the answers.`); continue; }
      if (!set[to].some((y) => y.id === id && (holds(y.quote, quote) || holds(quote, y.quote)))) set[to].push({ id, quote, found: 'reading', decision: null });
    }
  }
  for (const f of (r.follow_ups || []).slice(0, 8)) addFollowUp(set, { id: String(f.id || '').split('.')[0], target: /\.\d+\.[a-z]+$/.test(f.id || '') ? f.id : '', question: f.question, why: f.why || f.reason || '', found: 'reading' });
  return dropped;
}
export function addFollowUp(set, f) {
  const key = f.key || `${f.target || f.id}`;
  if (!f.question || set.followups.some((x) => x.key === key || squash(x.question) === squash(f.question))) return;
  set.followups.push({ key, id: f.id, target: f.target || '', question: f.question, why: f.why || '', found: f.found || 'app', rank: f.rank ?? 5, reply: '', at: '', state: 'open' });
}

/** Questions that code itself can work out. files = pictures and documents received. */
export function codeFollowUps(set, form, files = [], listed = []) {
  const qs = questions(form), get = (id) => set.facts.find((f) => f.id === id);
  for (const id of neededToStart(form)) if (get(id)?.status === 'missing') addFollowUp(set, { id, question: qs.get(id).label, why: 'The site cannot be planned well without it.', rank: 1 });
  const need = { SAL3: ['address', 'phone', 'hours'], FOD2: ['address', 'phone', 'hours'], GEN2: ['address', 'phone', 'hours'], REA3: ['reg', 'place', 'status'], INT3: ['perm'] };
  for (const [id, fields] of Object.entries(need)) {
    const f = get(id), q = qs.get(id);
    if (!q || !Array.isArray(f?.value)) continue;
    f.value.forEach((v, i) => { for (const k of fields) if (v.name && !v[k]) addFollowUp(set, { id, target: `${id}.${i + 1}.${k}`, question: `${v.name}: ${q.fields.find((x) => x.id === k).label.toLowerCase()}?`, why: 'The page shows a gap here until we know.', rank: 1 }); });
  }
  for (const o of set.offers) if (!o.decision) addFollowUp(set, { key: `offer-${o.id}`, id: o.id, question: `You wrote “${o.quote}” Until which date is this valid, and are there conditions?`, why: 'An offer without a last date is left off the site.', rank: 2 });
  if (!get('J4') || get('J4').status === 'missing') addFollowUp(set, { id: 'J4', question: 'Which pages of your business exist on Google, Instagram, Facebook or LinkedIn? Please paste the links.', why: 'Search engines use them to be sure who you are.', rank: 2 });
  const shown = files.map((f) => `${f.name} ${f.data.shows || ''} ${f.data.who || ''}`.toLowerCase()).join(' ');
  for (const id of ['D1', 'SAL5']) for (const p of Array.isArray(get(id)?.value) ? get(id).value : []) {
    const first = squash(p.name).split(/[ ,]/)[0];
    if (first && !shown.includes(first.toLowerCase())) addFollowUp(set, { key: `photo-${first}`, id, question: `Please send a photograph of ${squash(p.name).split(',')[0]}, or tell us to show the name only.`, why: 'Until then the page shows a plain panel with the name.', rank: 4 });
  }
  const missing = listed.filter((n) => !files.some((f) => f.name.toLowerCase() === n.toLowerCase()));
  if (missing.length) addFollowUp(set, { key: 'files', id: 'F3', question: `You listed these files, but they have not reached us: ${missing.join(', ')}. Could you send them?`, why: 'We only use files you have sent yourself.', rank: 3 });
  set.followups.sort((a, b) => a.rank - b.rank);
}
/** The question list for the client: open ones, at most eight, the most useful first. J4 always has its place. */
export function questionsForClient(set) {
  const open = set.followups.filter((f) => f.state === 'open'), top = open.slice(0, 8), j4 = open.find((f) => f.id === 'J4');
  if (j4 && !top.includes(j4)) top[top.length - 1] = j4;
  return top;
}
export function answerFollowUp(set, key, reply, at) {
  const f = set.followups.find((x) => x.key === key);
  if (!f) return;
  f.reply = squash(reply); f.at = at; f.state = f.reply ? 'answered' : 'open';
}

/* ---------- what may be used ---------- */
/** Facts with everything removed that is set aside. This is the only source for prompts, checks and pages. */
export function usable(set) {
  const cut = {}; // id -> quotes to remove
  const drop = (id, q) => { (cut[id] ||= []).push(q); };
  const add = [];
  for (const i of set.instructions) drop(i.id, i.quote);
  for (const c of set.conflicts) {
    c.sides.forEach((s, n) => { if (!c.decision || c.decision.take === 'none' || c.decision.take === 'text' || !sameSide(c, n)) drop(s.id, s.quote); });
    if (c.decision?.take === 'text' && c.decision.text) add.push([c.sides[0].id, c.decision.text]);
  }
  for (const o of set.offers) {
    if (!o.decision?.text) drop(o.id, o.quote);
    else add.push([o.id, `Offer terms confirmed on ${o.decision.at || 'request'}: ${o.decision.text}`]);
  }
  const out = new Map();
  for (const f of set.facts) {
    let value = f.value, status = f.status;
    for (const fu of set.followups.filter((x) => x.state === 'answered' && x.id === f.id && !String(x.key).startsWith('offer-') && !String(x.key).startsWith('photo-') && x.key !== 'files')) {
      const m = /^[A-Z]+\d+\.(\d+)\.([a-z]+)$/.exec(fu.target);
      if (m && Array.isArray(value)) value = value.map((v, i) => (i === m[1] - 1 ? { ...v, [m[2]]: fu.reply } : v));
      else if (Array.isArray(value)) add.push([f.id, fu.reply]);
      else value = value ? `${value}\n${fu.reply}` : fu.reply;
      if (status === 'missing' || status === 'drafted') status = 'confirmed';
    }
    for (const q of cut[f.id] || []) value = mapDeep(value, (s) => without(s, q));
    let note = (cut[f.id] || []).reduce((n, q) => without(n, q), f.note || '');
    const extra = add.filter(([id]) => id === f.id).map(([, t]) => t).join(' ');
    if (extra) note = squash(`${note} ${extra}`);
    if (status === 'missing') continue;
    out.set(f.id, { id: f.id, label: f.label, status, value, note, origin: f.origin, text: textOf(null, value, note), draft: f.wishes_draft && isEmpty(value) });
  }
  return out;
}
/** Sides that say the same as the chosen one stay in use. */
function sameSide(c, n) {
  if (c.decision.take === n) return true;
  const key = (s) => (String(s).match(/\b\d[\d,.]*\b/g) || [s.toLowerCase()]).join('|');
  return key(c.sides[n].quote) === key(c.sides[c.decision.take]?.quote ?? '');
}

export const openNeeded = (set, form) => { const u = usable(set); return neededToStart(form).filter((id) => { const f = u.get(id); return !f || (!f.text && !f.draft); }); };
/** What must be settled before "Facts are right" can be pressed. */
export function factsBlockers(set, form) {
  const out = [];
  for (const c of set.conflicts) if (!c.decision) out.push(`Choose which answer is right: ${c.topic}.`);
  const open = openNeeded(set, form);
  if (open.length > 5) out.push(`${open.length} essential answers are missing. At most five may be open. Send the follow-up questions first.`);
  if (!set.not_say_ok) out.push('Confirm the list of words that must not appear.');
  if (!set.business_ok) out.push('Confirm the business details.');
  return out;
}
