// Finds dates that a visitor sees, and tells "updated in" from a founding year or a copyright year.
import { typesOf } from './view.mjs';

const M = 'january february march april may june july august september october november december'.split(' '), MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const FORMS = [
  [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MON})\\.?,?\\s+(\\d{4})\\b`, 'gi'), (m) => [m[3], month(m[2]), m[1]]], [new RegExp(`\\b(${MON})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'gi'), (m) => [m[3], month(m[1]), m[2]]],
  [/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m) => [m[1], m[2], m[3]]], [/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/g, (m) => [m[3], m[2], m[1]]], [new RegExp(`\\b(${MON})\\.?,?\\s+(\\d{4})\\b`, 'gi'), (m) => [m[2], month(m[1]), 28]],
];
const month = (t) => M.findIndex((x) => x.startsWith(t.toLowerCase().slice(0, 3))) + 1;
export function datesIn(text) {
  const out = []; let t = String(text); for (const [re, get] of FORMS) t = t.replace(re, (...a) => { const m = a.slice(0, 5), [y, mo, d] = get(m).map(Number), date = new Date(Date.UTC(y, mo - 1, d)), at = a.find((x, i) => i > 0 && typeof x === 'number'); if (y >= 1990 && y < 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) out.push({ date, text: m[0], at }); return ' '.repeat(m[0].length); });
  return out;
}
const COPY = /©|copyright|\(c\)/i, SAID = /\b(updated?|published|posted|revised|reviewed|modified|changed|as of|valid from|last (checked|change))\b/i;
export const visibleDate = (p) => p.blocks.some((b) => !b.hidden && !COPY.test(b.t) && datesIn(b.t).length) || p.times.some((t) => t.text && /\d/.test(t.text));
/** The newest date that says "published" or "updated", on the page or in its data. */
export function newest(p, s) {
  const l = []; for (const b of p.blocks) if (!b.hidden && !COPY.test(b.t) && b.t.length < 400) for (const d of datesIn(b.t)) if (SAID.test(b.t.slice(Math.max(0, d.at - 60), d.at))) l.push({ date: d.date, text: b.t.slice(Math.max(0, d.at - 40), d.at + d.text.length).trim() });
  for (const x of s.nodes) if (x.page === p.path && /Article|Posting|WebPage|Product|Service|FAQPage/.test(typesOf(x.node).join())) for (const k of ['dateModified', 'datePublished']) { const d = new Date(x.node[k]); if (x.node[k] && !Number.isNaN(+d)) l.push({ date: d, text: `${k}: ${x.node[k]}` }); }
  for (const k of ['article:modified_time', 'article:published_time']) { const d = new Date(p.share[k]); if (p.share[k] && !Number.isNaN(+d)) l.push({ date: d, text: `${k}: ${p.share[k]}` }); }
  return l.sort((a, b) => b.date - a.date)[0] || null;
}
