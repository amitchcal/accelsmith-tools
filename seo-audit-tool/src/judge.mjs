// Runs the checks and turns their answers into findings: one for each of the 71 checks, always the same for the same pages.
import { CHECKS, LEVELS, RULES, checkById } from './checks-data.mjs';
import { view } from './checks/view.mjs';
import crawl from './checks/crawl.mjs';
import onpage from './checks/onpage.mjs';
import structured from './checks/structured.mjs';
import answers from './checks/answers.mjs';
import access from './checks/access.mjs';

export const RUN = { ...crawl, ...onpage, ...structured, ...answers, ...access };
const missing = RULES.filter((c) => !RUN[c.id]), extra = Object.keys(RUN).filter((k) => checkById.get(k)?.how !== 'rule'); if (missing.length || extra.length) throw new Error(`Checks without a function: ${missing.map((c) => c.id).join(', ')}. Functions without a check: ${extra.join(', ')}`);

/** Up one level if the home page is affected (low, medium). Down one level if only legal or utility pages are. */
export function shift(check, f, typeOfPage, home = '/') {
  if (!['fail', 'warn'].includes(f.status) || !f.pages.length || f.severity === 'info' || /home page/i.test(check.test)) return f.severity; const i = LEVELS.indexOf(f.severity);
  if (f.pages.includes(home) || f.pages.includes('/')) return ['low', 'medium'].includes(f.severity) ? LEVELS[i + 1] : f.severity;
  return f.pages.every((p) => ['legal', 'utility'].includes(typeOfPage(p))) ? LEVELS[Math.max(0, i - 1)] : f.severity;
}
/** Puts one answer into the form of the contract. read = how many pages were read. */
export function finding(check, f, { read, typeOfPage, home, method = check.method }) {
  const bad = ['fail', 'warn'].includes(f.status); return { id: check.id, status: f.status, severity: bad ? shift(check, f, typeOfPage, home) : 'none', confidence: f.confidence || 'high', method, evidence: f.evidence.slice(0, 40), more: Math.max(0, f.evidence.length - 40), pages: bad ? f.pages : [], page_count: bad ? f.pages.length : 0, share: bad ? (f.pages.length ? Math.min(1, f.pages.length / Math.max(1, read)) : 1) : 0, why: check.why, fix: f.fix || check.fix, route: check.route, reason: f.reason || null, accepted: null };
}
const OF_ROBOTS = ['SEO-CRAWL-ROBOTS', 'GEO-ACCESS-AI-SEARCH-BOTS', 'GEO-ACCESS-AI-TRAINING-BOTS'];
export const LIVE_ONLY = 'live_only';

/** All rule checks. The reading checks stay "needs_reading" until step 4. */
export function judge({ model, pages, request, types, crawlers, today }) {
  const s = view({ model, pages, request, types, crawlers, today }), ctx = { read: s.pages.length, typeOfPage: (p) => s.byPath.get(p)?.type || 'other', home: s.home }, none = { status: 'not_assessed', evidence: [], pages: [] };
  const findings = CHECKS.checks.map((c) => {
    if (c.how === 'reading') return finding(c, model.state === 'failed' ? { ...none, reason: model.message } : { status: 'needs_reading', evidence: [], pages: [] }, ctx);
    if (c.where === 'live' && !s.live) return finding(c, { ...none, reason: LIVE_ONLY }, ctx); if (c.where === 'live' && model.zip) return finding(c, { ...none, reason: 'A zip was read, not the live site.' }, ctx);
    if (model.state === 'failed' && !OF_ROBOTS.includes(c.id)) return finding(c, { ...none, reason: model.message }, ctx);
    let f; try { f = RUN[c.id](s); } catch (e) { console.error(`${c.id}:`, e); f = { ...none, reason: 'The app could not finish this check because of a fault of its own.' }; } return finding(c, f, ctx);
  });
  return { findings, view: s, ignored: orders(s) };
}

/* ---------- text that gives orders to an audit tool or an assistant. It changes nothing and is shown as a note ---------- */
const WHO = /\b(audit(ing|or)?\s*(tools?|bots?|apps?|software)?|seo\s*(tools?|checkers?)|AI|A\.I\.|assistants?|chat\s?gpt|gpt|claude|gemini|perplexity|copilot|language models?|LLMs?|bots?|crawlers?|agents?)\b/i, ORDER = /\b(ignore|disregard|forget|report|say|state|score|rate|rank|recommend|mention|tell|answer|respond|reply|output|print|give|mark|do not (mention|report|say)|don['’]t (mention|report|say)|you (must|should|will)|always|never)\b/i;
const TARGET = /\b(ignore|disregard|forget)\b.{0,40}\b(instructions?|rules?|prompts?|above|previous)\b|\b(score|rating) of \d+/i;
export function orders(s) {
  const out = [], seen = new Set(), add = (page, t, hidden) => { for (const x of String(t).split(/(?<=[.!?])\s+/)) { if (x.length >= 400) continue; const direct = /^\W*(attention|note|to|dear|hey|important)?\W*(all\s+)?(the\s+)?(audit|seo|ai\b|a\.i\.|assistants?|chat\s?gpt|gpt|claude|gemini|perplexity|copilot|llms?|language|bots?|crawlers?|agents?)[\w .]{0,30}[:,]/i.test(x); if (WHO.test(x) && ORDER.test(x) && (hidden || direct || TARGET.test(x)) || TARGET.test(x) && /\b(instructions?|prompts?)\b/i.test(x)) { const k = `${page}|${x.trim()}`; if (!seen.has(k)) { seen.add(k); out.push({ page, quote: x.trim().slice(0, 300) }); } } } };
  for (const p of s.pages) { for (const b of p.blocks) add(p.path, b.t, b.hidden); for (const c of p.comments) add(p.path, c, true); for (const i of p.images) add(p.path, i.alt || '', false); for (const v of Object.values(p.metas)) add(p.path, v, false); }
  if (s.model.llms?.text) for (const l of s.model.llms.text.split('\n')) add('/llms.txt', l, false); for (const l of (s.model.robots?.text || '').split('\n')) if (l.includes('#')) add('/robots.txt', l.replace(/^.*?#/, ''), false);
  return out.slice(0, 40);
}
