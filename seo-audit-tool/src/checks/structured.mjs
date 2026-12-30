// Structured data (JSON-LD) and share tags. Which properties an item needs stands in audit-checks.json.
import { CHECKS } from '../checks-data.mjs';
import { fail, has, isLocal, isOrg, isPerson, isType, pass, quote, report, skip, typesOf, warn } from './view.mjs';

const NEED = new Map(Object.entries(CHECKS.schema_properties).flatMap(([k, v]) => k.split(',').map((t) => [t.trim(), v])));
const DATES = ['datePublished', 'dateModified', 'dateCreated', 'uploadDate', 'startDate', 'endDate', 'validFrom', 'validThrough', 'priceValidUntil', 'foundingDate', 'birthDate', 'expires'];
const ISO = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01])(T([01]\d|2[0-4]):?[0-5]\d(:?[0-5]\d([.,]\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)?)?)?)?$/;
/** Left to the AEO and GEO checks. */
const others = (n) => isLocal(n) || isOrg(n) || isPerson(n) || isType(n, 'FAQPage', 'QAPage', 'HowTo');
const context = (c) => [].concat(c || []).some((x) => (typeof x === 'string' ? /^https?:\/\/(www\.)?schema\.org\/?/i.test(x) : /schema\.org/i.test(x?.['@vocab'] || '')));
/** A price can also stand in a price specification, and a review inside a product needs no itemReviewed. */
const given = (n, x, k) => has(n, k) || (['price', 'priceCurrency'].includes(k) && [].concat(n.priceSpecification || []).some((p) => p && has(p, k))) || (k === 'itemReviewed' && !!x.parent);
const rules = (x) => typesOf(x.node).map((t) => [t, NEED.get(t)]).filter(([, r]) => r);
const own = (s) => s.nodes.filter((x) => !x.ref && !others(x.node));

export default {
  'SEO-SD-ERRORS'(s) {
    if (!s.pages.some((p) => p.jsonld.length)) return skip('There is no structured data to check.'); const out = [];
    for (const p of s.pages) for (const b of p.jsonld) {
      if (b.error) { const at = Number(/position (\d+)/.exec(b.error)?.[1]); out.push(fail('medium', p.path, `The block on line ${b.line} of the code cannot be read${at ? `, near ${quote(b.raw.slice(Math.max(0, at - 40), at + 20))}` : ''}: ${b.error}`)); continue; }
      const tops = [].concat(b.data).filter((x) => x && typeof x === 'object'), inside = tops.flatMap((x) => (x['@graph'] ? [].concat(x['@graph']) : [x])); if (inside.length && inside.every((n) => typesOf(n).length && others(n))) continue;
      if (tops.some((x) => !context(x['@context']))) out.push(fail('medium', p.path, `The block on line ${b.line} of the code does not name schema.org as its context`));
    }
    for (const x of own(s)) { for (const [t, r] of rules(x)) for (const k of r.required) if (!given(x.node, x, k)) out.push(fail('medium', x.page, `${t}${x.node.name ? ` ${quote(x.node.name, 60)}` : ''} lacks ${k}`)); for (const k of DATES) for (const v of [].concat(x.node[k] ?? [])) if (typeof v !== 'string' || !ISO.test(v.trim())) out.push(fail('medium', x.page, `${x.types[0]}: ${k} is not a date in the form 2026-12-30: ${quote(typeof v === 'object' ? JSON.stringify(v) : v, 60)}`)); }
    return report(out, `${s.pages.reduce((n, p) => n + p.jsonld.length, 0)} blocks of structured data, all can be read`);
  },
  'SEO-SD-WARNINGS'(s) {
    const l = own(s).filter((x) => rules(x).length); if (!l.length) return s.pages.some((p) => p.jsonld.length) ? pass('No item for which further details are recommended') : skip('There is no structured data to check.');
    return report(l.flatMap((x) => rules(x).map(([t, r]) => [t, r.recommended.filter((k) => !has(x.node, k))]).filter(([, m]) => m.length).map(([t, m]) => warn('low', x.page, `${t}${x.node.name ? ` ${quote(x.node.name, 60)}` : ''} could also name ${m.join(', ')}`))), `${l.length} items carry all recommended details`);
  },
  'SEO-SD-NONE'(s) { const l = s.pages.filter((p) => p.jsonld.length); return l.length ? pass(`${l.length} of ${s.pages.length} pages carry structured data`, l[0].path) : report([warn('low', s.home, 'No page carries structured data')], '', { site: true }); },
  'SEO-SOCIAL-TAGS': (s) => report(s.ix.map((p) => [p, ['og:title', 'og:description', 'og:image', 'og:url', 'og:type', 'twitter:card'].filter((k) => !p.share[k])]).filter(([, m]) => m.length).map(([p, m]) => warn('low', p.path, `Missing share tags: ${m.join(', ')}`)), 'All pages carry the tags for shared links'),
};
