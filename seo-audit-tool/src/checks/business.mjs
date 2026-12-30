// Finds the places on a site where name, address and phone stand together: the footer, an address block, the text, the structured data.
import { has, isLocal } from './view.mjs';

const STREET = /\b(road|rd|street|st|lane|avenue|ave|marg|nagar|sarani|path|market|floor|building|bldg|tower|plaza|complex|colony|sector|block|phase|plot|flat|shop|house|park|gardens?|chowk|cross|layout|enclave|vihar|bagh|puram|pur|salai|highway)\b/i;
const PIN = /\b([1-9]\d{2})\s?(\d{3})\b(?!\s?\d)/;
const OWN = /\b(bookings?|appointments?|reservations?|whats\s?app|enquir\w+|inquir\w+|sales|support|service|complaints?|accounts?|billing|emergency|admissions?|careers?|hr|orders?|delivery|manager|owner|office|reception|landline|fax|toll[- ]free|customer care|branch|studio|workshop|warehouse|after hours|home visits?)\b[^.\n|]{0,24}$/i;
const NUMBER = /(?<![\w₹$.,/-])(\+?\(?\d[\d\s().-]{7,17}\d)(?![\w/-])/g;

/** Phone numbers in a text, by their last ten digits. "own" = the number has its own label beside it, such as Bookings. */
export function phonesIn(full) {
  const text = String(full).slice(0, 3000), out = []; for (const m of text.matchAll(NUMBER)) { const d = m[1].replace(/\D/g, ''); if (d.length < 10 || d.length > 13 || /^(19|20)\d\d\D+(19|20)\d\d/.test(m[1]) || /^\d{4}-\d{2}-\d{2}/.test(m[1])) continue; out.push({ ten: d.slice(-10), text: m[1].trim(), own: OWN.test(text.slice(Math.max(0, m.index - 40), m.index)) }); } return out;
}
const words = (a) => new Set((String(a).toLowerCase().match(/[\p{L}\p{M}]{3,}/gu) || []).filter((w) => !STREET.test(w) && w !== 'india')), numbers = (a) => new Set((String(a).replace(PIN, ' ').match(/\d+/g) || []));
const pin = (a) => { const m = PIN.exec(a); return m ? m[1] + m[2] : null; };
/** A house number and a street within the same few capitalised words: "14 Palash Lane", "Shop 5, Anand Market, MG Road". A year in a sentence is no house number. */
const HOUSE = /(?<![\d₹$.,-])(?:\b(?:[Ss]hop|[Ff]lat|[Pp]lot|[Hh]ouse|[Uu]nit|[Dd]oor|[Rr]oom|[Nn]o)\.?\s+(?:[Nn]o\.?\s*)?)?(?!(?:19|20)\d\d\b)#?(?:\b[A-Z]-)?\d{1,4}[A-Za-z]?(?:[/-]\d{1,4}[A-Za-z]?)*,?(?:\s+[\p{Lu}\p{Lo}\d#(][\p{L}\p{M}\d.'’/()&-]*,?){0,8}/gu;
/** The part of a text that is an address: up to its PIN code, or from the house number to the end of the sentence. Prose with a year and a comma is none. */
function addressIn(t) {
  if (t.length > 600) return null; const line = t.replace(NUMBER, ' ').replace(/[\w.+-]+@[\w.-]+/g, ' ').replace(/\s+/g, ' ').trim(); if (line.length < 8) return null;
  const m = PIN.exec(line), part = m ? line.slice(0, m.index + m[0].length) : line, start = [...part.matchAll(HOUSE)].find((x) => STREET.test(x[0]) || (m && STREET.test(part.slice(x.index))));
  const from = start ? start.index : m ? Math.max(0, ...[...part.matchAll(/(?!(?:ave|road|bldg|opp|near)\.)\b[a-z]{3,}[.!?]\s+(?=\p{Lu})/gu)].map((x) => x.index + x[0].length)) : -1; if (from < 0) return null;
  const got = part.slice(from).split(m ? /$^/ : /(?<=\p{Ll}{3})[.!?;](?:\s|$)/u)[0].replace(/^(address|visit us|find us|location)\s*:?\s*/i, '').trim(); return got.length <= 200 && STREET.test(got) && (m || /,/.test(got)) ? got : null;
}

export function units(s) {
  const out = []; for (const p of s.pages) {
    const seen = p.blocks.filter((b) => !b.hidden && b.t && !b.level), foot = seen.filter((b) => b.in === 'footer'), addr = seen.filter((b) => b.addr && b.in !== 'footer'), body = seen.filter((b) => b.main && !b.addr && addressIn(b.t));
    const add = (list, where) => { if (!list.length) return; const text = list.map((b) => b.t); const a = text.map(addressIn).find(Boolean) || (pin(text.join(', ')) ? addressIn(text.join(', ')) : null), tel = text.flatMap(phonesIn).filter((x) => !x.own); if (a || tel.length) out.push({ page: p.path, where, address: a, phones: tel, name: null }); };
    add(foot, 'Footer'); add(addr, 'Address block'); for (const b of body) add([b], 'Text');
  }
  for (const x of s.nodes) { if (!isLocal(x.node) || x.ref) continue; const a = [].concat(x.node.address || [])[0], text = typeof a === 'string' ? a : a ? [a.streetAddress, a.addressLocality, a.postalCode].filter(Boolean).join(', ') : null, tel = [].concat(x.node.telephone || []).flatMap((t) => phonesIn(` ${t}`)); if (text || tel.length || has(x.node, 'name')) out.push({ page: x.page, where: 'Structured data', address: text || null, phones: tel, name: typeof x.node.name === 'string' ? x.node.name : null }); }
  return out;
}
/** Two spellings belong to the same address if the PIN codes agree, or one is missing, and most words are shared. */
function same(a, b) { const x = pin(a), y = pin(b); if (x && y && x !== y) return false; const p = words(a), q = words(b), n = [...p].filter((w) => q.has(w)).length; return n / Math.max(1, Math.min(p.size, q.size)) >= (x && y ? 0.5 : 0.75); }
export function addressGroups(list) {
  const groups = []; for (const u of list) { if (!u.address) continue; let g = groups.find((x) => same(x.key, u.address)); if (!g) { g = { key: u.address, units: [] }; groups.push(g); } g.units.push(u); const a = numbers(g.key), b = numbers(u.address); if (a.size && b.size && ![...b].every((n) => a.has(n)) && ![...a].every((n) => b.has(n))) u.other = g.key; }
  return groups;
}
