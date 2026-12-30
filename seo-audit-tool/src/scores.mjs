// The three scores, worked out exactly as "scoring" in audit-checks.json says. Nobody can type a score.
import { CHECKS } from './checks-data.mjs';

const S = CHECKS.scoring, AREAS = ['seo', 'aeo', 'geo'];
/** One decimal, halves up. The tiny number takes away the error of binary fractions. */
export const round1 = (x) => Math.floor(x * 10 + 0.5 + 1e-9) / 10;
export const spread = (share) => (share >= 0.25 ? S.spread.site_wide_or_25_percent_of_pages_or_more : share >= 0.05 ? S.spread['5_to_25_percent'] : S.spread.under_5_percent);
const judged = (f) => ['fail', 'warn', 'pass'].includes(f.status);
export const deduction = (f) => (['fail', 'warn'].includes(f.status) ? S.base[f.severity] * spread(f.share) * S.confidence[f.confidence] * S.status[f.status] : 0);
export const categoryScore = (list) => round1(Math.max(0, 100 - list.reduce((n, f) => n + deduction(f), 0)));
/** cats = { crawl: 90, ... } with null for a category in which nothing was judged. */
export function areaScore(area, cats) { let sum = 0, w = 0; for (const [k, v] of Object.entries(S.weights[area])) if (cats[k] != null) { sum += cats[k] * v; w += v; } return w ? round1(sum / w) : null; }
export function scores(findings) {
  const by = new Map(findings.map((f) => [f.id, f])), out = { scores: {}, coverage: {}, categories: {} };
  for (const a of AREAS) {
    const mine = CHECKS.checks.filter((c) => c.area === a).map((c) => [c, by.get(c.id)]), cats = {}; for (const k of Object.keys(S.weights[a])) { const l = mine.filter(([c, f]) => c.category === k && judged(f)).map(([, f]) => f); cats[k] = l.length ? categoryScore(l) : null; }
    out.categories[a] = cats; out.scores[a] = areaScore(a, cats); out.coverage[a] = Math.round((mine.filter(([, f]) => judged(f)).length / mine.length) * 100) / 100;
  }
  return out;
}
export const PARTIAL = 0.6;
