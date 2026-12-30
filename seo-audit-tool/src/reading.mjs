// Step 4: the 12 checks that need judgement. Makes the prompt, and checks every reply before it counts.
import fs from 'node:fs';
import path from 'node:path';
import { ASSETS } from './config.mjs';
import { READING, allowed, checkById } from './checks-data.mjs';
import { setting } from './db.mjs';
import { countWords } from './read/html.mjs';

export const ORIGINAL = fs.readFileSync(path.join(ASSETS, 'data', 'reading-prompt.txt'), 'utf8').trim();
export const template = () => setting('reading_prompt') || { version: 1, text: ORIGINAL };
export const PLACES = ['{site}', '{phrases}', '{questions}', '{checks}', '{pages}'];
const ORDER = ['home', 'about', 'service', 'prices', 'faq', 'contact', 'article'], MAX_PAGES = 12, MAX_WORDS = 1200;

/** At most 12 pages, at most 1,200 words each, without the menu and without hidden text. */
export function chosen(view) { return ORDER.flatMap((t) => view.pages.filter((p) => p.type === t)).slice(0, MAX_PAGES); }
function textOf(p) { const out = []; let n = 0; for (const b of p.blocks) { if (b.hidden || !b.t || b.in === 'nav') continue; const w = countWords(b.t); if (n + w > MAX_WORDS) { out.push('(cut here)'); break; } n += w; out.push(b.level ? `h${b.level}: ${b.t}` : b.t); } return out; }
export function prompt(view) {
  const q = view.request, l = chosen(view), left = view.pages.length - l.length;
  const parts = {
    '{site}': `${q.site_name}${q.place ? `, ${q.place}` : ''}. ${q.local_business ? 'Serves local customers' : 'Not a local business'}. Language: ${q.language}. Address: https://${view.domain}/`,
    '{phrases}': q.search_phrases.length ? q.search_phrases.map((x) => `"${x}"`).join(', ') : 'none given', '{questions}': q.questions.length ? q.questions.map((x) => `"${x}"`).join(', ') : 'none given',
    '{checks}': `\n${READING.map((c) => `- ${c.id} | ${c.title} | ${c.test}`).join('\n')}`,
    '{pages}': `\nWORDS OF MAIN TEXT ON EVERY PAGE THAT WAS READ: ${view.pages.map((p) => `${p.path} (${p.type}) ${p.mainWords}`).join(', ')}${left > 0 ? `\nThe text of ${left} further pages is not included here.` : ''}\n${l.map((p) => JSON.stringify({ path: p.path, type: p.type, words: p.mainWords, title: p.title || '', headings: p.blocks.filter((b) => b.level && b.t && !b.hidden).map((b) => b.t), text: textOf(p) })).join('\n')}`,
  };
  return template().text.replace(/\{(site|phrases|questions|checks|pages)\}/g, (m) => parts[m]);
}

/* ---------- reading the reply ---------- */
function objects(t) { // all complete JSON objects in a text; braces inside quoted text are respected
  const out = []; let depth = 0, start = -1, str = false, esc = false;
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; } if (c === '"' && depth) str = true; else if (c === '{') { if (!depth++) start = i; } else if (c === '}' && depth && !--depth) { out.push(t.slice(start, i + 1)); start = -1; } }
  return { list: out, open: depth > 0 ? t.slice(start) : '' };
}
const parse = (s) => { try { return JSON.parse(s); } catch { try { return JSON.parse(s.replace(/,\s*([}\]])/g, '$1')); } catch { return null; } } };
/** Several parts are joined by the ID of the check. A list that broke off gives the results that are complete. */
export function parts(text) {
  const clean = String(text || '').replace(/\r/g, '').replace(/^\s*```[a-z]*\s*$/gim, '').replace(/[\u200b\ufeff]/g, ''); if (!clean.trim()) throw new Error('The box is empty. Copy the whole reply and paste it here.');
  const { list, open } = objects(clean), found = list.map(parse).filter((x) => x && typeof x === 'object'); if (open) found.push(...objects(open.slice(1)).list.map(parse).filter((x) => x?.id));
  if (!found.length) throw new Error('There is no JSON in this reply. In the same chat, write: “Return the JSON object only.” Then copy the new reply.');
  const results = found.flatMap((x) => (Array.isArray(x.results) ? x.results : x.id ? [x] : [])), ignored = found.flatMap((x) => (Array.isArray(x.ignored_instructions) ? x.ignored_instructions : [])); return { results, ignored, open: !!open, extra: found.flatMap((x) => Object.keys(x)) };
}
const near = (t) => String(t ?? '').normalize('NFKC').toLowerCase().replace(/[’‘´`]/g, "'").replace(/[“”„«»]/g, '"').replace(/[–—−]/g, '-').replace(/…|\.\.\./g, '').replace(/[\s\u00ad\u200b-\u200d|]+/g, '');
const PROMISE = /\b(will|shall|guarantees?|guaranteed|ensures?|makes? sure|is certain to)\b[^.]{0,60}\b(rank|ranks|ranking|rankings|cited|citations?|mentioned|traffic|visitors|visits|first page|top of (google|search)|appear in (chatgpt|ai|google))\b/i;
const str = (v) => (typeof v === 'string' ? v.trim() : '');

/** Returns { good: {id: result}, faults: [{id, text}], ignored }. Only what passes every test counts. */
export function checkReply(text, view, before = {}) {
  const r = parts(text), good = { ...before }, faults = [], seen = new Map(), say = (id, t) => faults.push({ id, text: t }), pages = new Map(view.pages.map((p) => [p.path, near([p.title, p.description, ...p.blocks.filter((b) => b.t).map((b) => b.t)].join(' '))]));
  if (r.extra.some((k) => /score/i.test(k)) || r.results.some((x) => Object.keys(x).some((k) => /score/i.test(k)))) say(null, 'The reply holds a score. Scores are worked out by the app. Leave them out.');
  for (const x of r.results) {
    const id = str(x.id).toUpperCase(), c = checkById.get(id); if (!c || c.how !== 'reading') { say(null, `“${str(x.id) || 'without a name'}” is not one of the 12 checks.`); continue; } if (seen.has(id) && JSON.stringify(seen.get(id)) !== JSON.stringify(x)) { delete good[id]; say(id, 'This check stands in the reply twice, with different results.'); continue; } seen.set(id, x);
    const wrong = [], status = str(x.status).toLowerCase(), severity = ['fail', 'warn'].includes(status) ? str(x.severity).toLowerCase() : 'none', ok = allowed(c);
    if (!ok.has(`${status} ${severity}`)) wrong.push(`“${status || 'nothing'} ${severity}” is not allowed. The test allows: ${[...ok].map((k) => k.replace(' none', '')).join(', ')}.`);
    const evidence = (Array.isArray(x.evidence) ? x.evidence : []).filter((e) => e && typeof e === 'object').map((e) => ({ page: str(e.page) || '/', quote: str(e.quote) })), bad = ['fail', 'warn'].includes(status);
    for (const e of evidence) { if (!e.page.startsWith('/')) { const p = view.toPath?.(e.page); if (p) e.page = p; } if (!pages.has(e.page) && pages.has(`${e.page}/`)) e.page += '/'; if (!pages.has(e.page)) { wrong.push(`The page “${e.page}” was not read.`); continue; } if (e.quote && !pages.get(e.page).includes(near(e.quote.replace(/^h[1-6]:\s*/i, '')))) wrong.push(`The quote “${e.quote.slice(0, 120)}” is not on the page ${e.page}.`); }
    if (bad && !evidence.length) wrong.push('It names no page.'); if (bad && evidence.some((e) => !e.quote) && !str(x.reason)) wrong.push('A quote is empty and no reason is given. Say what is missing.'); if (status === 'not_assessed' && !str(x.reason)) wrong.push('It says “not_assessed” without a reason.'); if (PROMISE.test(`${str(x.fix)} ${str(x.reason)}`)) wrong.push('The text promises a result in search or with AI assistants. Say only what to change.');
    if (wrong.length) { delete good[id]; wrong.forEach((w) => say(id, w)); } else good[id] = { status, severity, confidence: ['high', 'medium', 'low'].includes(str(x.confidence).toLowerCase()) ? str(x.confidence).toLowerCase() : 'medium', evidence, fix: str(x.fix).slice(0, 600), reason: str(x.reason).slice(0, 600), by: 'ai' };
  }
  for (const c of READING) if (!good[c.id] && !faults.some((f) => f.id === c.id)) say(c.id, r.open ? 'The reply broke off before this check.' : 'This check is missing in the reply.');
  return { good, faults, ignored: r.ignored.map((x) => (typeof x === 'string' ? { page: '/', quote: x.slice(0, 300) } : { page: str(x?.page) || '/', quote: str(x?.quote || x?.text).slice(0, 300) })).filter((x) => x.quote).slice(0, 20) };
}
export const correction = (faults) => { const ids = [...new Set(faults.map((f) => f.id).filter(Boolean))]; return `Please correct your last reply. These faults were found:\n${faults.map((f) => `- ${f.id ? `${f.id}: ` : ''}${f.text}`).join('\n')}\n\nThe rules from the first message still hold. Quote only words that stand on the named page, exactly as they are written there.\nReturn one JSON object and nothing else, in the same form ("contract": "site-reading/1.0", "results": [...], "ignored_instructions": [])${ids.length ? `, with only these checks: ${ids.join(', ')}` : ''}.`; };
/** Without phrases or questions two checks cannot be judged, whoever judges them. */
export function withoutBasis(request) { const none = { severity: 'none', confidence: 'high', evidence: [], fix: '', by: 'app' }, out = {}; if (!request.search_phrases.length) out['SEO-CONTENT-KEYWORDS'] = { ...none, status: 'not_assessed', reason: 'No search phrases were given.' }; if (!request.search_phrases.length && !request.questions.length) out['AEO-ANSWER-COVERAGE'] = { ...none, status: 'not_assessed', reason: 'No questions and no search phrases were given.' }; return out; }
/** The answer of a reader in the form of a check. "Missing everywhere" concerns the site, not single pages. */
export function asAnswer(r, read) {
  const bad = ['fail', 'warn'].includes(r.status), named = [...new Set(r.evidence.map((e) => e.page))], absent = bad && r.evidence.every((e) => !e.quote) && (named.length >= read / 2 || named.includes('/'));
  const quotes = r.evidence.filter((e) => e.quote).map((e) => ({ page: e.page, detail: `“${e.quote}”` })), evidence = bad ? (quotes.length ? quotes : [{ page: named[0] || '/', detail: r.reason }]) : quotes.length ? quotes.slice(0, 3) : r.reason ? [{ page: named[0] || '/', detail: r.reason }] : [];
  if (bad && quotes.length && r.reason) evidence[0] = { ...evidence[0], detail: `${evidence[0].detail} ${r.reason}` };
  return { status: r.status, severity: r.severity, confidence: r.confidence, evidence, pages: bad && !absent ? named : [], reason: r.status === 'not_assessed' ? r.reason : null, fix: r.fix };
}
