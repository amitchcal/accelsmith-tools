// The life of an audit: asked for, read, checked, judged, compared. One audit at a time, in the background, also when the page is closed.
import { accepted, acceptFinding, addFile, addRecord, audit, auditByRequest, audits, auditsIn, changeAudit, changeSite, createAudit, createSite, dropPages, file, fileBytes, pages, records, savePage, setting, site, siteByKey } from './db.mjs';
import { CHECKS, READING, checkById } from './checks-data.mjs';
import { Reader } from './net/fetch.mjs';
import { openZip, ZipReader } from './read/zip.mjs';
import { crawl } from './read/crawl.mjs';
import { finding, judge } from './judge.mjs';
import { view } from './checks/view.mjs';
import { scores } from './scores.mjs';
import { compare, decide, effective, faulty, holds, onPurpose } from './compare.mjs';
import { asAnswer, checkReply, correction, prompt, withoutBasis } from './reading.mjs';
import { overLimit, paidCall, ready } from './auto.mjs';
import { speedOf } from './psi.mjs';
import { settleOutside } from './access.mjs';

export const crawlers = () => setting('crawlers') || CHECKS.ai_crawlers;
export const STATES = { queued: 'Waiting for its turn', reading: 'Reading the site', checking: 'Running the checks', needs_reading: 'Waits for the checks that need reading', done: 'Finished', partial: 'Stopped early', failed: 'Not finished' };
export const OVER = ['needs_reading', 'done', 'partial', 'failed'];
const progress = new Map(), stops = new Set();
export const progressOf = (run) => progress.get(run) || null;
export const stop = (run) => stops.add(run);

/* ---------- start ---------- */
/** request must have passed readRequest or come from the screen. The same request_id gives the same run. */
export async function begin(request, { zip = null, zipName = '', limit = setting('page_limit'), siteId = null, via = 'screen', place = '', access = 'owner', consent = false, wish = null } = {}) {
  const known = auditByRequest(request.request_id); if (known) return known; if (!request.address && !zip) throw Object.assign(new Error('This request names no address. Add the zip of the site.'), { status: 400 }); if (zip) await openZip(zip); // refuses a bad zip before anything is stored
  const s = siteId ? site(siteId) : siteByKey(request.project_key) || createSite({ name: request.site_name, domain: request.live_domain, place, from_builder: via !== 'screen' }, request.project_key);
  let mode = request.review_mode; if (via === 'link' && mode === 'api' && (!setting('link_api') || ready().length)) mode = 'paste';
  const all = audits(s.id), last = all.filter((a) => a.state === 'done').at(-1), prev = request.previous_run_id ? all.find((a) => a.run_id === request.previous_run_id) : null, same = prev && prev.state === 'done' && prev.data.request.environment === request.environment && prev.data.review_mode === mode;
  const a = createAudit(s.id, request.request_id, { request, review_mode: mode, limit: Math.min(200, Math.max(10, Number(limit) || 50)), via, access, consent, wish, place: place || s.data.place || '', previous: same ? prev.run_id : null, new_series: !!last && !same, round: same ? (prev.data.round || 0) + 1 : 0, zip: null });
  if (zip) { const id = addFile(s.id, a.run_id, 'zip', zipName || 'site.zip', zip); changeAudit(a.run_id, (d) => { d.zip = id; }); }
  changeSite(s.id, (d) => { d.name = request.site_name; d.domain = request.live_domain; if (via !== 'screen') d.from_builder = true; if (place) d.place = place; }); wake(); return audit(a.run_id);
}

/* ---------- the worker ---------- */
let busy = null;
export function wake() { busy ||= (async () => { await null; try { for (let a; (a = auditsIn('queued')[0]);) await runOne(a); } finally { busy = null; } })(); return busy; }
/** After a restart: what was being read begins again. */
export function resume() { for (const a of auditsIn('needs_reading')) if (a.data.api_running) changeAudit(a.run_id, (d) => { d.api_running = null; d.api_error = 'The app was closed while the AI was reading. Please send it again.'; }); for (const a of auditsIn('reading', 'checking')) { dropPages(a.run_id); changeAudit(a.run_id, () => {}, 'queued'); } return wake(); }
export const idle = async () => { while (busy) await busy; };

async function runOne(a) {
  const run = a.run_id, q = a.data.request; changeAudit(run, () => {}, 'reading'); progress.set(run, { pages: 0, now: 'robots.txt' });
  try {
    let n = 0; const reader = a.data.zip ? new ZipReader(await openZip(fileBytes(file(a.site_id, a.data.zip))), q.live_domain) : new Reader({ home: q.address, stopped: () => stops.has(run) });
    const model = await crawl({ request: q, reader, zip: !!a.data.zip, limit: a.data.limit, probes: q.environment === 'live' && (a.data.access !== 'outside' || a.data.consent) ? crawlers().filter((c) => c.probe).map((c) => c.name) : [], tell: (t) => progress.set(run, { pages: t.pages ?? progress.get(run)?.pages ?? 0, now: t.now }), save: (p) => savePage(run, ++n, p) });
    if (q.environment === 'live' && !a.data.zip && setting('psi_key') && model.state === 'done') { progress.set(run, { pages: model.pages_read, now: 'speed, at PageSpeed Insights' }); const l = pages(run).filter((p) => p.kind === 'page'), s = view({ model, pages: l, request: q }), more = s.pages.find((p) => p.type === 'service'); try { model.speed = { pages: [] }; for (const p of [s.homePage, more].filter(Boolean)) model.speed.pages.push(await speedOf(s.model.place.origin + p.path, p.path)); } catch (e) { model.speed = { error: e.message }; } }
    changeAudit(run, (d) => { d.model = model; d.message = model.message; }, 'checking'); progress.set(run, { pages: model.pages_read, now: 'checks' }); rejudge(run);
    const way = a.data.review_mode, end = model.state !== 'done' ? model.state : way === 'rules' ? 'done' : 'needs_reading'; if (end === 'needs_reading') changeAudit(run, (d) => { d.reading = { ...withoutBasis(q) }; });
    changeAudit(run, (d) => { d.step = end === 'failed' ? 2 : end === 'needs_reading' ? 4 : 5; d.done = { ...d.done, ...(end === 'failed' ? {} : { 2: true, 3: true }), ...(way === 'rules' && end === 'done' ? { 4: true } : {}) }; }, end); settle(run);
    if (end === 'needs_reading' && way === 'api') await readByApi(run).catch((e) => changeAudit(run, (d) => { d.api_error = e.message; }));
  } catch (e) { console.error(e); changeAudit(run, (d) => { d.message = 'The audit ended because of a fault in the app. Please run it again.'; if (!d.findings) Object.assign(d, blank(q, d.message)); }, 'failed'); } finally { progress.delete(run); stops.delete(run); }
}
const blank = (q, why) => { const ctx = { read: 0, typeOfPage: () => 'other', home: '/' }, l = CHECKS.checks.map((c) => finding(c, { status: 'not_assessed', evidence: [], pages: [], reason: c.where === 'live' && q.environment !== 'live' ? 'live_only' : why }, ctx)); return { rule_findings: l, findings: l, ...scores(l), comparison: null, ignored: [] }; };

/* ---------- findings ---------- */
export const viewOf = (a) => view({ model: a.data.model, pages: pages(a.run_id), request: { ...a.data.request, place: a.data.place }, types: a.data.types, crawlers: crawlers() });
/** Runs the rule checks again over the kept pages, for example after a page type was corrected. */
export function rejudge(run) {
  const a = audit(run), l = pages(run); if (!l.length && a.data.model.state !== 'failed') throw new Error('The copies of these pages were deleted after 90 days. Please make a new check.');
  const j = judge({ model: a.data.model, pages: l, request: a.data.request, types: a.data.types, crawlers: crawlers(), today: new Date(a.at) }); changeAudit(run, (d) => { d.rule_findings = j.findings.map((f) => settleOutside(f, d)); d.page_types = Object.fromEntries(j.view.pages.map((p) => [p.path, p.type])); d.titles = Object.fromEntries(j.view.pages.map((p) => [p.path, p.title])); d.home = j.view.home; d.rule_ignored = j.ignored; }); return settle(run);
}
/** Puts rule checks, reading checks and tests by hand together, works out scores, comparison and decision. Called after every change. */
export function settle(run) {
  const a = audit(run), d = a.data, s = site(a.site_id); if (!d.rule_findings) return a; const ctx = { read: d.model?.pages_read || 0, typeOfPage: (p) => d.page_types?.[p] || 'other', home: d.home || '/' };
  const findings = d.rule_findings.map((f) => { const c = checkById.get(f.id), r = d.reading?.[f.id], h = d.by_hand?.[f.id]; if (r && a.state !== 'failed') return { ...finding(c, asAnswer(r, ctx.read), { ...ctx, method: r.by === 'person' ? `${c.method}+person` : c.method }), by: r.by }; if (h) return { ...finding(c, h, { ...ctx, method: `${c.method}+person` }), by: 'person' }; return f; });
  const prev = d.previous && audit(d.previous), usable = prev?.state === 'done' && prev.data.findings, all = accepted(s.id), raw = usable ? compare(prev.data.findings, findings, d.previous) : null, outcomes = lastFix(s.id, d.previous) || {};
  const dismissed = findings.filter((f) => faulty(f) && all[f.id]?.kind === 'wrong' && holds(f.id, all, raw, run)).map((f) => f.id), counted = effective({ findings, dismissed }), sc = scores(counted), before = usable ? { findings: effective(prev.data), scores: prev.data.scores } : null, comparison = before ? compare(before.findings, counted, d.previous) : null;
  const seen = new Set(), ignored = [...(d.rule_ignored || []), ...(d.read_ignored || [])].filter((x) => { const k = `${x.page}|${x.quote.toLowerCase().replace(/\W/g, '')}`; return !seen.has(k) && seen.add(k); });
  const decision = decide({ findings: counted, scores: sc.scores, status: ['partial', 'failed'].includes(a.state) ? a.state : 'done', message: d.message, environment: d.request.environment, comparison, before, newSeries: d.new_series, round: d.round, accepted: onPurpose(all), outcomes, run });
  return changeAudit(run, (x) => { Object.assign(x, { findings, dismissed, ...sc, comparison, ignored, decision }); });
}
/** What became of each finding in the last round, from the fix_result for the audit before. */
export function lastFix(siteId, run) { const f = run && records(siteId, 'fix', run).at(-1); return f ? Object.fromEntries(f.data.changes.map((c) => [c.finding_id, c.outcome])) : null; }

/* ---------- step 4 ---------- */
export const promptOf = (a) => prompt(viewOf(a));
const complete = (run) => { const a = audit(run); if (a.state === 'needs_reading' && READING.every((c) => a.data.reading[c.id])) changeAudit(run, (d) => { d.done[4] = true; d.step = Math.max(d.step, 5); d.run4 = null; }, 'done'); return settle(run); };
export function takeReply(run, text) {
  const a = audit(run), v = viewOf(a), fixed = withoutBasis(a.data.request), people = Object.fromEntries(Object.entries(a.data.reading || {}).filter(([, r]) => r.by === 'person')), r = checkReply(text, v, a.data.run4?.good || {}), good = { ...r.good, ...fixed, ...people }, faults = r.faults.filter((f) => !f.id || !(fixed[f.id] || people[f.id]));
  if (faults.length) { changeAudit(run, (d) => { d.run4 = { good, faults, text: String(text).slice(0, 200000), correction: correction(faults) }; d.read_ignored = r.ignored; }); return { faults }; }
  changeAudit(run, (d) => { d.reading = good; d.run4 = null; d.read_ignored = r.ignored; d.api_error = null; }); complete(run); return { faults: [] };
}
/** The owner judges one check. "status severity" must be one that the test allows. */
export function judgeByHand(run, id, r) { changeAudit(run, (d) => { d.reading = { ...d.reading, [id]: { confidence: 'high', fix: '', ...r, by: 'person' } }; if (d.run4) { d.run4.faults = d.run4.faults.filter((f) => f.id !== id); d.run4.good[id] = d.reading[id]; if (!d.run4.faults.length) { d.reading = { ...d.run4.good, ...d.reading }; d.run4 = null; } else d.run4.correction = correction(d.run4.faults); } }); return complete(run); }
export function leaveOut(run) { changeAudit(run, (d) => { d.review_mode = 'rules'; d.reading = {}; d.run4 = null; d.done[4] = true; d.step = Math.max(d.step, 5); }, 'done'); const a = audit(run), p = a.data.previous && audit(a.data.previous); if (p && p.data.review_mode !== 'rules') changeAudit(run, (d) => { d.previous = null; d.new_series = true; d.round = 0; }); return settle(run); }
/** Another way for this audit. Another way is another series, so an earlier audit of another way is no longer compared. */
export function setWay(run, way) { const a = audit(run); if (a.data.review_mode === way) return a; const p = previousFor(a, way); changeAudit(run, (d) => { d.review_mode = way; d.previous = p?.run_id || null; d.new_series = !p && a.n > 1; d.round = p ? (p.data.round || 0) + 1 : 0; }); return settle(run); }
export const previousFor = (a, way = a.data.review_mode) => audits(a.site_id).filter((x) => x.n < a.n && x.state === 'done' && x.data.request.environment === a.data.request.environment && x.data.review_mode === way).at(-1) || null;
export async function readByApi(run) {
  const a = audit(run), p = promptOf(a); changeAudit(run, (d) => { d.api_error = null; d.api_running = new Date().toISOString(); });
  try { const messages = [{ role: 'user', content: p }]; for (let i = 0; i < 2; i++) { const t = await paidCall(a.site_id, run, messages), r = takeReply(run, t); if (!r.faults.length) return; messages.push({ role: 'assistant', content: t }, { role: 'user', content: correction(r.faults) }); } throw new Error('Two replies did not pass the checks. Read what is left below, judge it by hand, or use the way Paste.'); } finally { changeAudit(run, (d) => { d.api_running = null; }); }
}
export const canPay = (p) => (ready().length ? `Please enter ${ready().join(', ')} in Settings first.` : overLimit(p));

/** After “Not a fault”, or after it was taken back: all checks of the site are worked out again, oldest first, so that before and after stay comparable. */
export function settleAll(siteId) { for (const a of audits(siteId)) if (a.data.rule_findings) settle(a.run_id); }

/* ---------- fix results ---------- */
export function takeFix(run, fix) { const a = audit(run); if (records(a.site_id, 'fix', run).some((r) => JSON.stringify(r.data) === JSON.stringify(fix))) return; addRecord(a.site_id, run, 'fix', fix); for (const c of fix.changes) if (c.outcome === 'declined') acceptFinding(a.site_id, c.finding_id, c.what || 'Declined by the owner', 'declined', run); }
