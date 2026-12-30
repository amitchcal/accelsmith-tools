// Step 7: the rounds with the Audit Tool. Contract "site-loop/1.0". The builder starts every exchange; only the next audit can prove a fix.
import { randomUUID } from 'node:crypto';
import { addRow, changeProject, goBack, project, row, rows, saveRow, setting, version } from './db.mjs';
import { CHECKS, checkById } from './checks-data.mjs';
import { addFollowUp, usable } from './facts.mjs';
import { questionsAndAnswers } from './ownwords.mjs';
import { applySection, buildOf, contentFaults, contentOf, editFacts, factsOf, makeBuild, planOf, saveContent } from './work.mjs';

const WEIGHT = { info: 0, none: 0, low: 1, medium: 2, high: 3, critical: 4 };
const heavy = (f) => WEIGHT[f.severity] >= 2, faulty = (f) => f.status === 'fail' || f.status === 'warn';
const slim = (s) => String(s ?? '').slice(0, 2000);

/* ---------- request ---------- */
export function makeRequest(id, { environment = 'preview', address = null, reviewMode = 'paste' } = {}) {
  const p = project(id), s = factsOf(id), b = s.business, plan = planOf(id), build = buildOf(id), last = rows(id, 'audit').filter((a) => a.data.result && a.data.environment === environment && a.data.review_mode === reviewMode).at(-1);
  const kept = p.data.audit?.kept_run && environment === 'preview' ? p.data.audit.kept_run : last?.data.result.run_id || null;
  const request = {
    contract: 'site-loop/1.0', type: 'audit_request', request_id: randomUUID(), project_key: p.key, site_name: b.name, environment, address, live_domain: b.domain, build_id: build.name,
    local_business: !!b.address, language: 'en-IN', search_phrases: plan.pages.map((x) => x.phrase).filter(Boolean).slice(0, 10), questions: questionsAndAnswers(usable(s).get('B4')?.text || '').map((q) => q.title).slice(0, 10),
    ai_crawlers: p.data.crawlers || { search: 'allow', training: 'allow' }, review_mode: reviewMode, previous_run_id: kept,
  };
  const rowId = addRow(id, 'audit', { request, environment, review_mode: reviewMode, build: build.number, build_name: build.name, result: null, decision: null, state: 'asked' });
  return { rowId, request };
}

/* ---------- result ---------- */
/** Reads an audit_result and refuses anything that does not fit, in plain words. */
export function readResult(id, text) {
  let r; try { r = typeof text === 'string' ? JSON.parse(text.replace(/^\uFEFF/, '')) : text; } catch { throw new Error('This file is not an audit result. Drop the file "audit-result.json" from the Audit Tool.'); }
  if (r?.contract !== 'site-loop/1.0' || r.type !== 'audit_result') throw new Error('This file is not an audit result of a known version.');
  const p = project(id), build = buildOf(id);
  if (r.project_key !== p.key) throw new Error(`This result belongs to the project "${r.project_key}", not to "${p.key}".`);
  if (!['preview', 'live'].includes(r.environment)) throw new Error('The result does not say whether it is for the preview or the live site.');
  if (r.build_id !== build.name) throw new Error(`This result is for ${r.build_id}, but this step shows ${build.name}. Drop the right file, or run the audit again for this build.`);
  if (!['done', 'partial', 'failed'].includes(r.status)) throw new Error('The result has no known status.');
  const list = Array.isArray(r.findings) ? r.findings : [], unknown = list.filter((f) => !checkById.has(f.id)).map((f) => f.id), seen = new Set();
  const findings = [];
  for (const f of list) {
    const c = checkById.get(f.id); if (!c || seen.has(f.id)) continue; seen.add(f.id);
    findings.push({ id: f.id, status: ['fail', 'warn', 'pass', 'not_assessed', 'needs_reading'].includes(f.status) ? f.status : 'not_assessed', severity: f.severity in WEIGHT ? f.severity : 'none', confidence: slim(f.confidence), method: slim(f.method), evidence: (Array.isArray(f.evidence) ? f.evidence : []).slice(0, 50).map((e) => ({ page: slim(e?.page), detail: slim(e?.detail) })), pages: (Array.isArray(f.pages) ? f.pages : []).slice(0, 200).map(slim), page_count: Number(f.page_count) || 0, why: slim(f.why || c.why), fix: slim(f.fix || c.fix), route: c.route, reason: f.reason ? slim(f.reason) : null, accepted: f.accepted ? slim(f.accepted) : null });
  }
  if (r.status === 'done' && !findings.length) throw new Error('The result holds no findings, not even passed ones. Run the audit again.');
  const n = (x) => (typeof x === 'number' && x >= 0 && x <= 100 ? x : null);
  return { result: { contract: r.contract, type: r.type, request_id: slim(r.request_id), run_id: slim(r.run_id), project_key: r.project_key, build_id: r.build_id, environment: r.environment, review_mode: ['rules', 'paste', 'api'].includes(r.review_mode) ? r.review_mode : 'paste', status: r.status, message: r.message ? slim(r.message) : null, pages_read: Number(r.pages_read) || 0,
    scores: { seo: n(r.scores?.seo), aeo: n(r.scores?.aeo), geo: n(r.scores?.geo) }, coverage: { seo: Number(r.coverage?.seo) || 0, aeo: Number(r.coverage?.aeo) || 0, geo: Number(r.coverage?.geo) || 0 }, findings, comparison: r.comparison || null, manual_tests: Array.isArray(r.manual_tests) ? r.manual_tests.slice(0, 20) : [], ignored_instructions: Array.isArray(r.ignored_instructions) ? r.ignored_instructions.slice(0, 20).map((x) => ({ page: slim(x.page), quote: slim(x.quote) })) : [] }, unknown, absent: CHECKS.checks.filter((c) => !seen.has(c.id)).map((c) => c.id) };
}
export function compare(before, now) {
  const out = { fixed: [], still_open: [], worse: [], new: [], not_comparable: [] }; if (!before) return null;
  const old = new Map(before.findings.map((f) => [f.id, f]));
  for (const f of now.findings) {
    const o = old.get(f.id), judged = (x) => ['pass', 'fail', 'warn'].includes(x.status);
    if (!o) { if (faulty(f)) out.new.push(f.id); continue; }
    if (!judged(f)) { if (faulty(o)) out.not_comparable.push(f.id); continue; }
    if (!judged(o)) { if (faulty(f)) out.new.push(f.id); continue; }
    if (o.method && f.method && o.method !== f.method) { if (faulty(o) || faulty(f)) out.not_comparable.push(f.id); continue; }
    if (faulty(o) && f.status === 'pass') out.fixed.push(f.id);
    else if (faulty(f) && (o.status === 'pass' || (o.status === 'warn' && f.status === 'fail') || WEIGHT[f.severity] > WEIGHT[o.severity])) out.worse.push(f.id);
    else if (faulty(o) && faulty(f)) out.still_open.push(f.id);
  }
  return out;
}

/* ---------- the stop rule ---------- */
/** round = fix rounds done in this series. outcomes = last outcome of each finding. accepted = { id: reason }. */
export function decide({ result, before = null, round = 0, accepted = {}, acceptedIn = {}, outcomes = {} }) {
  if (result.status !== 'done') return { decision: 'ERROR', row: 1, round, reason: `The audit did not finish. ${result.message || ''} Run it again. The round does not count.`.replace(/\s+/g, ' '), open: [] };
  let newSeries = false;
  if (before && (before.environment !== result.environment || before.review_mode !== result.review_mode)) { newSeries = true; round = 0; before = null; }
  const cmp = compare(before, result), preview = result.environment === 'preview';
  const taken = (f) => (f.accepted || accepted[f.id]) && (!cmp?.worse.includes(f.id) || acceptedIn[f.id] === result.run_id); // an older acceptance ends when a finding becomes worse
  const open = result.findings.filter((f) => faulty(f) && !taken(f) && !(preview && ['live', 'none'].includes(f.route)) && f.route !== 'none');
  const base = { round, newSeries, comparison: cmp, open: open.map((f) => f.id), reading: result.findings.filter((f) => f.status === 'needs_reading').length };
  const say = (decision, row_, reason) => ({ ...base, decision, row: row_, reason });
  if (!newSeries && preview && cmp) { const w = open.filter((f) => heavy(f) && cmp.worse.includes(f.id)); if (w.length) return say('UNDO', 3, `${w.map((f) => checkById.get(f.id).title).join('; ')}: this became worse. Go back to the earlier build.`); }
  const scores = Object.values(result.scores).filter((x) => x != null);
  if (!open.some(heavy) && (!open.length || (scores.length && scores.every((x) => x >= 90)))) return say('PASS', 4, base.reading ? `Passed on the automatic checks. ${base.reading} checks still need reading.` : 'No finding of weight is open. Go on to the tests by hand.');
  if (round >= 3) return say('STOP', 5, 'Three rounds of corrections are done. What is left needs a person.');
  if (round > 0 && before) { const better = ['seo', 'aeo', 'geo'].some((k) => (result.scores[k] ?? 0) > (before.scores[k] ?? 0)); if (!cmp.fixed.length && !better) return say('STOP', 6, 'The last round corrected nothing and raised no score. Another round of the same kind would not help.'); }
  const can = open.filter((f) => ['auto', 'approve'].includes(f.route) && !['needs_client', 'needs_owner', 'not_supported', 'blocked'].includes(outcomes[f.id]));
  if (can.length) return say('FIX', 7, `${can.length} ${can.length === 1 ? 'finding' : 'findings'} can be corrected here. Start the next round.`);
  return say('WAIT', 8, 'What is open needs an answer from the client or a decision from you.');
}
const loop = (p) => ({ round: 0, accepted: {}, accepted_in: {}, outcomes: {}, kept_run: null, left_out: [], ...(p.data.audit || {}) });
export const auditState = (id) => loop(project(id));
export const lastAudit = (id) => rows(id, 'audit').filter((a) => a.data.state !== 'withdrawn').at(-1) || null;
export function withdraw(id, rowId) { const a = row(id, rowId); a.data.state = 'withdrawn'; saveRow(id, rowId, a.data); }
export const lastResult = (id) => rows(id, 'audit').filter((a) => a.data.result).at(-1) || null;
/** The audit to compare with: the one named as previous, or the last one before this. */
function beforeOf(id, r) { const all = rows(id, 'audit').filter((a) => a.data.result && a.data.result.status === 'done' && a.id < r.id); return all.find((a) => a.data.result.run_id === r.data.request.previous_run_id)?.data.result || all.at(-1)?.data.result || null; }

export function takeResult(id, text) {
  const { result, unknown, absent } = readResult(id, text);
  let a = rows(id, 'audit').find((x) => x.data.request?.request_id === result.request_id);
  if (!a) throw new Error('This result does not answer a request from this project. Download the audit request here first.');
  a.data.result = result; a.data.state = 'answered'; a.data.unknown = unknown; a.data.absent = absent; saveRow(id, a.id, a.data);
  changeProject(id, (d) => { const l = loop({ data: d }); for (const f of result.findings) if (f.accepted) l.accepted[f.id] = f.accepted; if (result.environment === 'preview') l.kept_run = null; d.audit = l; });
  judge(id, a.id); askClient(id);
  return row(id, a.id).data;
}
/** What only the client can supply goes on the list of questions at once. */
export function askClient(id) {
  const a = lastResult(id), open = a.data.result.findings.filter((f) => f.route === 'client' && a.data.decision?.open.includes(f.id)); if (!open.length) return;
  editFacts(id, (s) => { for (const f of open) { const q = clientQuestion(f); addFollowUp(s, { key: `audit-${f.id}`, id: q.id, question: q.ask, why: f.why, rank: 2, found: 'audit' }); } });
}
/** Works the decision out again, also after every accept or decline. */
export function judge(id, rowId = lastResult(id)?.id) {
  const a = row(id, rowId), l = auditState(id), d = decide({ result: a.data.result, before: beforeOf(id, a), round: l.round, accepted: l.accepted, acceptedIn: l.accepted_in, outcomes: l.outcomes });
  a.data.decision = d; saveRow(id, rowId, a.data);
  changeProject(id, (x) => { const m = loop({ data: x }); m.round = d.round; if (d.newSeries) m.outcomes = {}; x.audit = m; });
  return a.data;
}
export function accept(id, finding, reason) {
  if (!String(reason || '').trim()) throw new Error('Please write why the finding is accepted as it is. The reason goes into the report.');
  const run = lastResult(id)?.data.result.run_id;
  changeProject(id, (d) => { const l = loop({ data: d }); l.accepted[finding] = String(reason).trim(); l.accepted_in[finding] = run; d.audit = l; });
  return judge(id);
}
export const takeBack = (id, finding) => { changeProject(id, (d) => { const l = loop({ data: d }); delete l.accepted[finding]; d.audit = l; }); return judge(id); };
/** A new fact from the client or the owner starts the count of rounds again. */
export function freshStart(id) { changeProject(id, (d) => { const l = loop({ data: d }); l.round = 0; l.outcomes = {}; d.audit = l; }); }

/* ---------- corrections ---------- */
const firstWords = (p) => p.sections.flatMap((s) => [...s.text, ...s.items.map((i) => i.text)]).filter((t) => t && !/\[\[/.test(t));
export function describePage(p, taken = new Set()) {
  let d = ''; for (const s of firstWords(p).join(' ').split(/(?<=[.!?])\s+/)) { const n = `${d} ${s}`.trim(); if (n.length > 160) break; d = n; if (d.length >= 100 && !taken.has(d)) break; }
  if (d.length < 70) { const t = firstWords(p).join(' '); d = t.slice(0, 157).replace(/\s+\S*$/, ''); if (!/[.!?]$/.test(d)) d += '.'; }
  return d;
}
const GENERIC = /^(click here|here|read more|more|learn more|know more|this|link|details)$/i;
/** Changes that need no yes: no fact and no body text changes, and each can be undone. */
function autoChange(content, f, ctx) {
  const pages = content.pages.filter((p) => !f.pages.length || f.pages.includes(p.address));
  if (/^SEO-ONPAGE-DESC-/.test(f.id)) {
    const list = f.id.endsWith('DUP') ? pages.slice(1) : pages, taken = new Set(content.pages.map((p) => p.description)); let n = 0;
    for (const p of list) { const d = describePage(p, taken); if (d.length >= 70 && d.length <= 160 && d !== p.description) { p.description = d; taken.add(d); n++; } }
    return n ? `Description written from the page's own first lines on ${list.map((p) => p.address).join(', ')}` : null;
  }
  if (['SEO-CRAWL-BROKEN-LINKS', 'SEO-ONPAGE-INTERNAL-LINKS'].includes(f.id)) {
    let n = 0; const ok = new Set(content.pages.map((p) => p.address));
    for (const p of content.pages) for (const s of p.sections) if (s.button) { const to = `/${s.button.to.replace(/^\/|\/$/g, '')}/`.replace('//', '/'); if (!/^(tel|mailto):/.test(s.button.to) && !ok.has(to)) { s.button.to = '/contact/'; n++; } if (GENERIC.test(s.button.label)) { s.button.label = `Go to ${content.pages.find((x) => x.address === to)?.name || 'the contact page'}`; n++; } }
    if (n) return `${n} links or link texts corrected`;
  }
  return ctx.rebuiltBefore ? null : 'Made again from the content';
}
/** One round: automatic corrections, approved changes, questions for the client. Returns the fix_result. */
export async function fixRound(id) {
  const a = lastResult(id), l = auditState(id), d = a.data.decision, from = buildOf(id), changes = [], content = structuredClone(contentOf(id));
  const open = a.data.result.findings.filter((f) => d.open.includes(f.id));
  for (const f of open) {
    const add = (outcome, what, by = 'builder') => { changes.push({ finding_id: f.id, outcome, what, approved_by: by }); l.outcomes[f.id] = outcome; };
    if (l.left_out.includes(f.id)) { add('blocked', 'Left out, because this change made the site worse in an earlier round'); continue; }
    if (f.route === 'auto') { const w = autoChange(content, f, { rebuiltBefore: l.outcomes[f.id] === 'changed' }); if (w) add('changed', w); else add('not_supported', `The fault came back after the file was made again: ${f.evidence[0]?.detail || f.fix}`); } else if (f.route === 'approve') {
      const pr = (a.data.proposals || []).filter((x) => x.finding === f.id);
      if (pr.some((x) => x.state === 'approved')) add('changed', pr.filter((x) => x.state === 'approved').map((x) => x.what).join('; '), 'owner');
      else add('needs_owner', 'No change has been approved yet');
    } else if (f.route === 'client') { editFacts(id, (s) => addFollowUp(s, { key: `audit-${f.id}`, id: clientQuestion(f).id, question: clientQuestion(f).ask, why: f.why, rank: 2, found: 'audit' }), 'the audit has a question'); add('needs_client', 'The question is on the follow-up list'); } else if (f.route === 'owner') add('needs_owner', f.fix);
  }
  for (const x of (a.data.proposals || []).filter((y) => y.state === 'approved' && !y.applied)) { applyProposal(content, x); x.applied = true; }
  if (JSON.stringify(content) !== JSON.stringify(contentOf(id))) saveContent(id, content, 'corrections after the audit');
  const to = await makeBuild(id, `Round ${l.round + 1} of corrections`);
  const fix = { contract: 'site-loop/1.0', type: 'fix_result', run_id: a.data.result.run_id, project_key: project(id).key, from_build: from.name, to_build: to.name, changes };
  a.data.fixed = true; saveRow(id, a.id, a.data);
  changeProject(id, (x) => { x.audit = { ...l, round: l.round + 1 }; });
  addRow(id, 'fix', { fix, audit: a.id, from: from.number, to: to.number });
  return fix;
}
function clientQuestion(f) {
  const where = f.pages.length ? ` (page ${f.pages.slice(0, 3).join(', ')})` : '';
  return { 'SEO-ONPAGE-ALT': { id: 'F3', ask: `What do these pictures show, in one line each${where}? ${f.evidence.map((e) => e.detail).join('; ').slice(0, 300)}` }, 'SEO-CONTENT-THIN': { id: 'C1', ask: `This page says little so far${where}. What else should a customer know: steps, time needed, what they receive, an example?` }, 'AEO-ANSWER-COVERAGE': { id: 'B4', ask: `How do you answer these questions? ${f.evidence.map((e) => e.detail).join('; ').slice(0, 400)}` }, 'AEO-LOCAL-NAP': { id: 'H1', ask: 'Name, address and phone are written in different ways. Which exact wording is right?' }, 'GEO-CITE-STATS': { id: 'E2', ask: `Where does this figure come from? ${f.evidence.map((e) => e.detail).join('; ').slice(0, 300)} Without a source it is taken out.` }, 'GEO-CITE-AUTHOR': { id: 'D1', ask: `Who wrote this page${where}, and may the name and experience be shown?` }, 'GEO-ENTITY-SAMEAS': { id: 'J4', ask: 'Which pages of your business exist on Google, Instagram, Facebook or LinkedIn? Please paste the links.' }, 'GEO-FRESH-STALE': { id: 'J9', ask: `Is this page still right${where}? Please look through it.` } }[f.id] || { id: 'J9', ask: f.fix };
}

/* ---------- changes that need the owner's yes ---------- */
export const TOP_ONLY = /^SEO-ONPAGE-TITLE|^SEO-CONTENT-KEYWORDS|^SEO-CRAWL-CANONICAL|^SEO-ONPAGE-URLS/;
export const wishFor = (f) => `${f.fix} Finding: ${checkById.get(f.id).title}. ${f.evidence.map((e) => `${e.page}: ${e.detail}`).join(' | ').slice(0, 800)}`;
/** From an AI reply, or typed by the owner. Nothing is changed until it is approved. */
export function propose(id, finding, address, sid, { reply = null, typed = null }) {
  const a = lastResult(id), content = contentOf(id); let next, before, after;
  if (reply != null) { const r = applySection(id, address, sid, reply); ({ before, after } = r); next = r.content.pages.find((p) => p.address === address); } else {
    next = structuredClone(content.pages.find((p) => p.address === address)); if (!next) throw new Error('This page does not exist.'); before = ''; after = '';
    for (const [k, v] of Object.entries(typed)) { if (!['title', 'description', 'headline', 'h1', 'phrase'].includes(k) || next[k] === v.trim()) continue; before += `${next[k]}\n`; after += `${v.trim()}\n`; next[k] = v.trim(); }
  }
  if (before.trim() === after.trim()) throw new Error('Nothing has changed.');
  const trial = structuredClone(content); trial.pages = trial.pages.map((p) => (p.address === address ? next : p));
  const old = new Set(contentFaults(id, content).map((x) => x.key)), faults = contentFaults(id, trial).filter((x) => x.level !== 'hint' && !old.has(x.key));
  a.data.proposals ||= []; const n = a.data.proposals.length + 1;
  a.data.proposals.push({ n, finding, address, sid, before, after, page: sid ? { section: next.sections.find((s) => s.id === sid) } : { top: Object.fromEntries(['title', 'description', 'headline', 'h1', 'phrase'].map((k) => [k, next[k]])) }, faults: faults.map((f) => f.message), what: `${sid ? `Section ${sid}` : 'Title and headings'} of ${address} changed`, state: 'waiting' });
  saveRow(id, a.id, a.data); return a.data.proposals.at(-1);
}
export function decideProposal(id, n, yes, reason = '') {
  const a = lastResult(id), x = a.data.proposals.find((q) => q.n === n); if (!x) throw new Error('This change does not exist.');
  if (yes && x.faults.length) throw new Error(`This text cannot be approved: ${x.faults.join(' ')}`);
  x.state = yes ? 'approved' : 'declined'; x.reason = reason; saveRow(id, a.id, a.data);
  if (!yes && reason) accept(id, x.finding, `Declined: ${reason}`);
  return judge(id);
}
function applyProposal(content, x) { const p = content.pages.find((q) => q.address === x.address); if (!p) return; if (x.page.top) Object.assign(p, x.page.top); else { const i = p.sections.findIndex((s) => s.id === x.sid); if (i >= 0) p.sections[i] = x.page.section; } }

/** Back to the build before the last round. The changes of that round are left out of the next one. */
export function undo(id) {
  const f = rows(id, 'fix').at(-1); if (!f) throw new Error('There is no earlier build to go back to.');
  const old = version(id, 'build', f.data.from).data, worse = lastResult(id).data.decision.comparison?.worse || [];
  for (const k of ['content', 'plan', 'look']) goBack(id, k, old[k]);
  goBack(id, 'build', f.data.from);
  const kept = row(id, f.data.audit);
  changeProject(id, (d) => { const l = loop({ data: d }); l.left_out = [...new Set([...l.left_out, ...f.data.fix.changes.filter((c) => c.outcome === 'changed').map((c) => c.finding_id)])]; l.kept_run = kept.data.result.run_id; d.audit = l; });
  const a = lastResult(id); a.data.undone = { to: old.name, worse, cause: f.data.fix.changes.filter((c) => c.outcome === 'changed') }; saveRow(id, a.id, a.data);
  // the audit of the kept build counts again
  const back = kept.data; delete back.fixed; delete back.proposals; const n = addRow(id, 'audit', { ...back, restored: true }); judge(id, n);
  return old.name;
}

/* ---------- the direct link ---------- */
export async function linkCall(method, pathName, body) {
  const base = setting('audit_tool_address').replace(/\/+$/, ''), key = setting('audit_tool_key'); if (!base || !key) throw new Error('The Audit Tool is not linked. Enter its address and the key in Settings, or pass the files by hand.');
  let r; try { r = await fetch(`${base}/api/link/v1/${pathName}`, { method, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000), redirect: 'error' }); } catch { throw new Error('The Audit Tool does not answer. Is it running, and is the address right?'); }
  if (r.status === 401) throw new Error('The Audit Tool does not accept the key. Create a new one there and paste it in Settings.');
  const text = await r.text(); let j = null; try { j = text ? JSON.parse(text) : null; } catch { /* handled below */ }
  return { status: r.status, body: j };
}
export async function testLink() { const r = await linkCall('GET', 'audits/link-test'); if (![200, 400, 404].includes(r.status)) throw new Error(`The Audit Tool answered with ${r.status}. Please check the address.`); return 'The link works. The Audit Tool knows the key.'; }
export async function startLinked(id, rowId) {
  const a = row(id, rowId), r = await linkCall('POST', 'audits', a.data.request);
  if (r.status === 400) throw new Error(`The Audit Tool refused the request: ${r.body?.message || r.body?.error || 'the format does not fit'}`);
  if (r.status !== 202 || !r.body?.run_id) throw new Error(`The Audit Tool answered with ${r.status}.`);
  a.data.run_id = r.body.run_id; a.data.state = 'queued'; a.data.asked_at = new Date().toISOString(); saveRow(id, rowId, a.data);
  const f = rows(id, 'fix').at(-1); if (f && !f.data.passed_on) { const x = await linkCall('POST', `audits/${encodeURIComponent(f.data.fix.run_id)}/fix-result`, f.data.fix).catch(() => null); if (x?.status === 204) { f.data.passed_on = true; saveRow(id, f.id, f.data); } }
  return a.data;
}
/** One look at the progress. The screen asks again every 10 seconds and gives up after 15 minutes. */
export async function lookLinked(id, rowId) {
  const a = row(id, rowId), r = await linkCall('GET', `audits/${encodeURIComponent(a.data.run_id)}`), s = r.body?.state;
  if (r.status !== 200) throw new Error(`The Audit Tool answered with ${r.status}.`);
  a.data.state = s; a.data.pages_read = Number(r.body.pages_read) || 0; a.data.audit_url = /^https?:\/\//.test(r.body.audit_url || '') ? r.body.audit_url : ''; a.data.message = slim(r.body.message || '');
  if (s !== 'needs_reading' && !['done', 'partial', 'failed'].includes(s) && Date.now() - Date.parse(a.data.asked_at) > 15 * 60e3) { a.data.state = 'given_up'; a.data.message = 'No result after 15 minutes. Press "Try again".'; }
  saveRow(id, rowId, a.data);
  if (['done', 'partial', 'failed'].includes(s)) { const x = await linkCall('GET', `audits/${encodeURIComponent(a.data.run_id)}/result`); if (x.status === 200) return takeResult(id, x.body); }
  return row(id, rowId).data;
}
export const groups = (a, l) => { const out = { auto: [], approve: [], client: [], owner: [], live: [], accepted: [] }; for (const f of a.result.findings) if (faulty(f)) { if ((l.accepted[f.id] || f.accepted) && (!a.decision?.comparison?.worse?.includes(f.id) || l.accepted_in[f.id] === a.result.run_id)) out.accepted.push(f); else (out[f.route] || (out[f.route] = [])).push(f); } return out; };
