// Before and after, and the stop rule. The same table as in the Website Builder (contract "site-loop/1.0").
import { checkById } from './checks-data.mjs';

export const WEIGHT = { info: 0, none: 0, low: 1, medium: 2, high: 3, critical: 4 };
export const faulty = (f) => f.status === 'fail' || f.status === 'warn';
const judged = (f) => ['pass', 'fail', 'warn'].includes(f.status), heavy = (f) => WEIGHT[f.severity] >= 2;

/** before and now are lists of findings of the same project, environment and review mode. */
export function compare(before, now, previous) {
  const out = { previous_run_id: previous, fixed: [], still_open: [], worse: [], new: [], not_comparable: [] }, old = new Map(before.map((f) => [f.id, f]));
  for (const f of now) {
    const o = old.get(f.id); if (!o) { if (faulty(f)) out.new.push(f.id); continue; }
    if (!judged(f)) { if (faulty(o)) out.not_comparable.push(f.id); continue; } if (!judged(o)) { if (faulty(f)) out.new.push(f.id); continue; }
    if (o.method !== f.method) { if (faulty(o) || faulty(f)) out.not_comparable.push(f.id); continue; }
    if (faulty(o) && f.status === 'pass') out.fixed.push(f.id); else if (faulty(f) && (o.status === 'pass' || (o.status === 'warn' && f.status === 'fail') || WEIGHT[f.severity] > WEIGHT[o.severity])) out.worse.push(f.id); else if (faulty(f)) out.still_open.push(f.id);
  }
  return out;
}
/** An acceptance stays valid until the finding becomes worse in a later audit. accepted = { id: { reason, run_id } } */
export const holds = (id, accepted, comparison, run) => !!accepted[id] && (!comparison?.worse.includes(id) || accepted[id].run_id === run);

/** What the owner of the app marked "Not a fault" is a mistake of the check. It counts nowhere: not in the scores, not in a comparison, not in the decision, not in the report. d = audit.data */
export const WRONG = 'Marked “Not a fault” in the Audit Tool.';
export const effective = (d) => d.findings.map((f) => (d.dismissed?.includes(f.id) ? { ...f, status: 'not_assessed', severity: 'none', evidence: [], pages: [], page_count: 0, share: 0, reason: WRONG } : f));
/** Accepted as it is = a real point that was left on purpose. */
export const onPurpose = (accepted) => Object.fromEntries(Object.entries(accepted).filter(([, r]) => r.kind !== 'wrong'));

/** The first row that fits decides. round = fix rounds done in this series. */
export function decide({ findings, scores, status, message, environment, comparison = null, before = null, newSeries = false, round = 0, accepted = {}, outcomes = {}, run = '' }) {
  const say = (decision, row, reason, open = []) => ({ decision, row, reason, round, new_series: newSeries, open: open.map((f) => f.id) }); if (status !== 'done') return say('ERROR', 1, `The audit did not finish. ${message || ''} Run it again. The round does not count.`.replace(/\s+/g, ' '));
  const preview = environment === 'preview', open = findings.filter((f) => faulty(f) && f.route !== 'none' && !(preview && f.route === 'live') && !holds(f.id, accepted, comparison, run)), reading = findings.filter((f) => f.status === 'needs_reading').length, all = Object.values(scores).filter((x) => x != null);
  if (preview && comparison) { const w = open.filter((f) => heavy(f) && comparison.worse.includes(f.id)); if (w.length) return say('UNDO', 3, `${w.map((f) => checkById.get(f.id).title).join('; ')}: this became worse. Go back to the earlier version of the site.`, open); }
  if (!open.some(heavy) && (!open.length || (all.length && all.every((x) => x >= 90)))) return say('PASS', 4, reading ? `Passed on the automatic checks. ${reading} checks still need reading.` : 'No finding of weight is open. Go on to the tests by hand.', open);
  if (round >= 3) return say('STOP', 5, 'Three rounds of corrections are done. What is left needs a person.', open);
  if (round > 0 && comparison && before && !comparison.fixed.length && !['seo', 'aeo', 'geo'].some((k) => (scores[k] ?? 0) > (before.scores[k] ?? 0))) return say('STOP', 6, 'The last round corrected nothing and raised no score. Another round of the same kind would not help.', open);
  const can = open.filter((f) => ['auto', 'approve'].includes(f.route) && !['needs_client', 'needs_owner', 'not_supported', 'blocked'].includes(outcomes[f.id]));
  if (can.length) return say('FIX', 7, `${can.length} ${can.length === 1 ? 'finding' : 'findings'} can be corrected on the site. Pass the corrections on, then check again.`, open);
  return say('WAIT', 8, 'What is open needs an answer from the client or a decision from you.', open);
}
