// Optional: asks Google PageSpeed Insights for the speed of a live page, with the owner's own free key. Without a key the figures are typed in by hand (AM-06).
import { setting } from './db.mjs';

let base = 'https://www.googleapis.com'; export const usePsi = (b) => { base = b; }; // the tests put a stand-in here
export async function speedOf(url, page) {
  const u = `${base}/pagespeedonline/v5/runPagespeed?${new URLSearchParams({ url, strategy: 'mobile', category: 'performance', key: setting('psi_key') })}`; let r, j;
  try { r = await fetch(u, { signal: AbortSignal.timeout(90e3) }); j = await r.json(); } catch { throw new Error('PageSpeed Insights does not answer.'); }
  if (!r.ok) throw new Error(String(j?.error?.message || `answer ${r.status}`).replace(/key=[^&\s]+/g, 'key=…').slice(0, 200)); const m = j.loadingExperience?.metrics || {}, p = (k) => m[k]?.percentile, own = !j.loadingExperience?.origin_fallback, lab = j.lighthouseResult?.categories?.performance?.score, has = own && ['LARGEST_CONTENTFUL_PAINT_MS', 'CUMULATIVE_LAYOUT_SHIFT_SCORE', 'INTERACTION_TO_NEXT_PAINT'].some((k) => p(k) != null);
  return has ? { page, lcp: p('LARGEST_CONTENTFUL_PAINT_MS') != null ? p('LARGEST_CONTENTFUL_PAINT_MS') / 1000 : null, inp: p('INTERACTION_TO_NEXT_PAINT') ?? null, cls: p('CUMULATIVE_LAYOUT_SHIFT_SCORE') != null ? p('CUMULATIVE_LAYOUT_SHIFT_SCORE') / 100 : null } : { page, lab: lab == null ? null : Math.round(lab * 100) };
}
