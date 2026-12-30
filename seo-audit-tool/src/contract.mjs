// The three objects of the hand-over, contract "site-loop/1.0": reads audit_request and fix_result, writes audit_result.
import { CHECKS, NOTE, checkById } from './checks-data.mjs';
import { LIVE_ONLY } from './judge.mjs';
import { effective, holds, onPurpose } from './compare.mjs';

export const CONTRACT = 'site-loop/1.0';
export class FormatError extends Error { constructor(field, message) { super(message); this.field = field; this.status = 400; } }
const wrong = (f, m) => { throw new FormatError(f, `The field “${f}” ${m}`); };
const json = (v) => { if (typeof v !== 'string' && !Buffer.isBuffer(v)) return v; try { return JSON.parse(String(v).replace(/^\uFEFF/, '')); } catch { throw new FormatError('', 'This is not a file of the Website Builder: it holds no readable JSON.'); } };
const text = (o, f, n = 200, empty = false) => { const v = o[f]; if (typeof v !== 'string' || (!empty && !v.trim())) wrong(f, empty ? 'must be a text.' : 'is missing or empty.'); if (v.length > n) wrong(f, `is longer than ${n} characters.`); return v.trim(); };
const list = (o, f) => { const v = o[f] ?? []; if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) wrong(f, 'must be a list of texts.'); if (v.length > 10) wrong(f, 'may hold at most 10 entries.'); return v.map((x) => x.trim().slice(0, 300)).filter(Boolean); };
export const domainOf = (v) => { const t = String(v || '').trim(); if (!t) return ''; try { const u = new URL(/^[a-z]+:\/\//i.test(t) ? t : `https://${t}`); return /^[^.\s]+(\.[^.\s]+)+$/.test(u.hostname) ? u.hostname.toLowerCase().replace(/^www\./, '') : ''; } catch { return ''; } };

export function readRequest(v) {
  const o = json(v); if (!o || typeof o !== 'object' || Array.isArray(o)) throw new FormatError('', 'The request holds no object.'); if (o.contract !== CONTRACT) wrong('contract', `must be “${CONTRACT}”.`); if (o.type !== 'audit_request') wrong('type', 'must be “audit_request”.');
  if (!['preview', 'live'].includes(o.environment)) wrong('environment', 'must be “preview” or “live”.'); if (!['rules', 'paste', 'api'].includes(o.review_mode)) wrong('review_mode', 'must be “rules”, “paste” or “api”.');
  let address = null; if (o.address != null) { try { const u = new URL(o.address); if (!/^https?:$/.test(u.protocol)) throw 0; address = u.href.replace(/[^/]*$/, (m) => (/\./.test(m) || !m ? '' : `${m}/`)); } catch { wrong('address', 'must be a web address that begins with http:// or https://, or null.'); } } else if (o.environment === 'live') wrong('address', 'must name the live site.');
  const live = domainOf(o.live_domain); if (!live) wrong('live_domain', 'is not a domain, such as example.com. Enter the domain of the website in the builder first (step 3).'); const c = o.ai_crawlers ?? { search: 'allow', training: 'allow' }; for (const k of ['search', 'training']) if (!['allow', 'block'].includes(c?.[k])) wrong(`ai_crawlers.${k}`, 'must be “allow” or “block”.');
  if (typeof o.local_business !== 'boolean') wrong('local_business', 'must be true or false.'); if (o.previous_run_id != null && typeof o.previous_run_id !== 'string') wrong('previous_run_id', 'must be a text or null.');
  return { contract: CONTRACT, type: 'audit_request', request_id: text(o, 'request_id'), project_key: text(o, 'project_key'), site_name: text(o, 'site_name'), environment: o.environment, address, live_domain: live, build_id: text(o, 'build_id'), local_business: o.local_business, language: text(o, 'language', 35), search_phrases: list(o, 'search_phrases'), questions: list(o, 'questions'), ai_crawlers: { search: c.search, training: c.training }, review_mode: o.review_mode, previous_run_id: o.previous_run_id ?? null };
}
export const OUTCOMES = ['changed', 'declined', 'needs_client', 'needs_owner', 'not_supported', 'blocked'];
export function readFix(v) {
  const o = json(v); if (!o || typeof o !== 'object') throw new FormatError('', 'The file holds no object.'); if (o.contract !== CONTRACT) wrong('contract', `must be “${CONTRACT}”.`); if (o.type !== 'fix_result') wrong('type', 'must be “fix_result”.'); if (!Array.isArray(o.changes)) wrong('changes', 'must be a list.');
  return { contract: CONTRACT, type: 'fix_result', run_id: text(o, 'run_id'), project_key: text(o, 'project_key'), from_build: text(o, 'from_build'), to_build: text(o, 'to_build'), changes: o.changes.slice(0, 200).map((c, i) => { if (!checkById.has(c?.finding_id)) wrong(`changes[${i}].finding_id`, 'names no known check.'); if (!OUTCOMES.includes(c.outcome)) wrong(`changes[${i}].outcome`, `must be one of: ${OUTCOMES.join(', ')}.`); return { finding_id: c.finding_id, outcome: c.outcome, what: String(c.what || '').slice(0, 2000), approved_by: String(c.approved_by || '').slice(0, 100) }; }) };
}

const HAND = { 'SEO-TECH-CWV': ['AM-06', 'Speed can be measured only on the live address'], 'SEO-TECH-HTTPS': ['AM-07', 'The lock sign and the forms of the address can be tested only on the live site'] };
export function manualTests(findings, live) { return CHECKS.checks.filter((c) => c.where === 'live').map((c) => [c, findings.find((f) => f.id === c.id)]).filter(([c, f]) => f?.status === 'not_assessed' && (!live || HAND[c.id])).map(([c]) => ({ id: HAND[c.id]?.[0] ?? null, reason: HAND[c.id]?.[1] || 'Checked by the audit of the live site', findings: [c.id] })); }

/** a = the audit with findings, scores and comparison. accepted = what the owner accepted. */
export function makeResult(a, all = {}) {
  const accepted = onPurpose(all), findings = effective(a.data);
  const q = a.data.request, status = a.state === 'partial' ? 'partial' : a.state === 'failed' ? 'failed' : 'done';
  return { contract: CONTRACT, type: 'audit_result', request_id: q.request_id, run_id: a.run_id, project_key: q.project_key, build_id: q.build_id, environment: q.environment, review_mode: a.data.review_mode, status, message: a.data.message || null, pages_read: a.data.model?.pages_read || 0, scores: a.data.scores, coverage: a.data.coverage,
    findings: findings.map((f) => ({ id: f.id, status: f.status, severity: f.severity, confidence: f.confidence, method: f.method, evidence: f.evidence.map((e) => ({ page: e.page, detail: e.detail })), pages: f.pages, page_count: f.page_count, why: f.why, fix: f.fix, route: f.route, reason: f.status === 'not_assessed' ? f.reason || LIVE_ONLY : null, accepted: holds(f.id, accepted, a.data.comparison, a.run_id) && ['fail', 'warn'].includes(f.status) ? accepted[f.id].reason : null })),
    comparison: a.data.comparison || null, manual_tests: manualTests(findings.filter((f) => !a.data.dismissed?.includes(f.id)), q.environment === 'live'), ignored_instructions: a.data.ignored || [], note: NOTE };
}
