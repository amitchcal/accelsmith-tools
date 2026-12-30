// Answer engines: questions, their markup, summaries, how easily an answer is read aloud, and local details.
import { answerAfter, fail, has, isLocal, isType, merged, pass, plain, questionBlocks, quote, report, skip, warn } from './view.mjs';
import { units, addressGroups } from './business.mjs';

const INFO = ['service', 'prices', 'faq', 'about', 'article'];
const SUMMARY = /\b(at a glance|summary|in short|in brief|key (takeaways?|points|facts)|takeaways|tl;?dr|the short version|overview)\b/i;
const syllables = (w) => { const t = w.toLowerCase().replace(/[^a-z]/g, ''); if (!t) return 1; if (t.length <= 3) return 1; return Math.max(1, (t.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g) || []).length); };
/** Flesch reading ease. Higher is easier: 60 is plain English, under 50 is hard. */
export function flesch(text) { const w = text.match(/[A-Za-z0-9₹][A-Za-z0-9’',.-]*/g) || [], n = Math.max(1, (text.match(/[.!?](\s|$)/g) || []).length); return w.length ? 206.835 - 1.015 * (w.length / n) - 84.6 * (w.reduce((a, x) => a + syllables(x), 0) / w.length) : null; }
const words = (t) => (t.match(/\S+/g) || []).length;

export default {
  'AEO-ANSWER-QHEADINGS'(s) {
    const l = s.pages.filter((p) => INFO.includes(p.type)); if (l.length < 3) return skip(`Only ${l.length} ${l.length === 1 ? 'page gives' : 'pages give'} information about services, prices, questions or the business. At least 3 are needed for this check.`);
    const w = l.map((p) => [p, questionBlocks(p)]), without = w.filter(([, q]) => !q.length), share = 1 - without.length / l.length; if (share >= 0.3) return pass(`${l.length - without.length} of ${l.length} information pages have a question as a heading, for example ${quote(w.find(([, q]) => q.length)[1][0].t)}`, w.find(([, q]) => q.length)[0].path);
    return report(without.map(([p]) => (share ? warn : fail)('medium', p.path, `No heading is a question. The headings are ${p.blocks.filter((b) => b.level > 1 && b.main && b.t).slice(0, 3).map((b) => quote(b.t, 50)).join(', ') || 'missing'}`)), '');
  },
  'AEO-SCHEMA-FAQ'(s) {
    const faqs = s.nodes.filter((x) => isType(x.node, 'FAQPage') && !x.ref), out = [], asked = s.pages.map((p) => [p, questionBlocks(p).filter((q) => /\?\s*$/.test(q.t))]); if (!faqs.length && !asked.some(([, q]) => q.length)) return skip('The pages show no questions with answers.');
    for (const x of faqs) { const p = s.byPath.get(x.page), text = plain(p.blocks.filter((b) => !b.hidden).map((b) => b.t).join(' ')), qs = [].concat(x.node.mainEntity || []); if (!qs.length) out.push(fail('low', x.page, 'The FAQ data hold no question'));
      for (const q of qs) { const t = q?.name || q?.text || ''; if (!t || !text.includes(plain(t))) out.push(fail('low', x.page, `The FAQ data hold a question that the page does not show: ${quote(t || 'without text')}`)); else if (![].concat(q.acceptedAnswer || q.suggestedAnswer || []).some((a) => a && has(a, 'text'))) out.push(fail('low', x.page, `The FAQ data give no answer to ${quote(t)}`)); } }
    const missing = asked.filter(([p, q]) => q.length >= 3 && !faqs.some((x) => x.page === p.path)); out.push(...(out.length ? [] : missing.map(([p, q]) => warn('info', p.path, `${q.length} questions are shown, but there are no FAQ data for them`))));
    return report(out, faqs.length ? `The FAQ data match the questions on ${[...new Set(faqs.map((x) => x.page))].join(', ')}` : 'Fewer than three questions on each page, so no FAQ data are needed');
  },
  'AEO-SCHEMA-QAPAGE'(s) { const l = s.nodes.filter((x) => isType(x.node, 'QAPage') && !x.ref); if (!l.length) return skip('No page uses markup for questions that visitors answer.'); return report(l.filter((x) => { const q = [].concat(x.node.mainEntity || [])[0]; return !q || !has(q, 'name') || !(has(q, 'acceptedAnswer') || has(q, 'suggestedAnswer')) || q.answerCount == null; }).map((x) => fail('low', x.page, 'The QAPage data lack a question, an answer or answerCount')), 'The QAPage data are complete'); },
  'AEO-SCHEMA-HOWTO'(s) { const l = s.nodes.filter((x) => isType(x.node, 'HowTo') && !x.ref); if (!l.length) return skip('No page uses HowTo data.'); return report(l.filter((x) => !has(x.node, 'name') || !has(x.node, 'step')).map((x) => warn('info', x.page, `The HowTo data lack ${['name', 'step'].filter((k) => !has(x.node, k)).join(' and ')}`)), 'The HowTo data have a name and steps'); },
  'AEO-FORMAT-SUMMARY'(s) { const l = s.pages.filter((p) => p.mainWords > 800); return report(l.filter((p) => !p.blocks.some((b) => (b.level > 1 || b.tag === 'summary') && SUMMARY.test(b.t))).map((p) => warn('low', p.path, `The page has ${p.mainWords} words and no summary`)), l.length ? 'Every long page has a summary' : 'No page has more than 800 words'); },
  'AEO-VOICE-SPEAKABLE': () => skip('Not checked in this version. It matters only for news publishers.'),
  'AEO-VOICE-READABILITY'(s) {
    const l = s.pages.filter((p) => /^en\b/i.test(p.lang || s.request.language || '')).flatMap((p) => questionBlocks(p).map((q) => ({ p, q, a: answerAfter(p, q) }))).filter((x) => x.a && words(x.a.t) >= 20).map((x) => ({ ...x, v: flesch(x.a.t) })); if (!l.length) return skip('There are no English answers of 20 words or more after a question.');
    const o = l.map((x) => x.v).sort((a, b) => a - b), m = o.length % 2 ? o[(o.length - 1) / 2] : (o[o.length / 2 - 1] + o[o.length / 2]) / 2; if (m >= 50) return pass(`Middle value of ${l.length} answers: ${Math.round(m)} on the Flesch scale, where 50 or more is easy enough`, l[0].p.path);
    return report(l.filter((x) => x.v < 50).slice(0, 12).map((x) => warn('low', x.p.path, `Reading ease ${Math.round(x.v)}: ${quote(x.a.t)}`)), '');
  },
  'AEO-LOCAL-NAP'(s) {
    if (!s.local) return skip('This is not a business with local customers.'); const u = units(s), groups = addressGroups(u), phones = u.filter((x) => x.phones.length); if (!u.length || (!groups.length && !phones.length)) return skip('No address and no phone number was found on the pages.'); const out = [];
    for (const g of groups.length ? groups : [{ key: 'the business', units: u }]) {
      const l = groups.length === 1 ? u.filter((x) => !x.address || g.units.includes(x)) : g.units, sets = l.filter((x) => x.phones.length), count = new Map(); for (const x of sets) for (const n of new Set(x.phones.map((y) => y.ten))) count.set(n, (count.get(n) || 0) + 1);
      const home = sets.filter((x) => x.page === s.home).flatMap((x) => x.phones.map((y) => y.ten)), best = Math.max(0, ...count.values()), right = [...count].filter(([, n]) => n === best).map(([n]) => n), ref = new Set(right.length > 1 && home.length ? [...right.filter((n) => home.includes(n)), ...(right.some((n) => home.includes(n)) ? [] : right)] : right);
      const shown = (n) => sets.flatMap((x) => x.phones).find((y) => y.ten === n)?.text; for (const x of sets) if (!x.phones.some((y) => ref.has(y.ten))) out.push(fail('medium', x.page, `${x.where}: the phone number is ${quote(x.phones[0].text)}, but elsewhere it is ${quote(shown([...ref][0]))}${groups.length ? ` for the same address (${quote(g.key, 80)})` : ''}`));
      for (const x of g.units) if (x.other) out.push(fail('medium', x.page, `${x.where}: the address is written ${quote(x.address)}, but elsewhere ${quote(x.other)}`));
    }
    const names = u.filter((x) => x.name && s.name && !plain(x.name).includes(plain(s.name)) && !plain(s.name).includes(plain(x.name))); for (const x of names) out.push(fail('medium', x.page, `${x.where}: the business is called ${quote(x.name)}, but its name is ${quote(s.name)}`));
    const seen = new Set(); return report(out.filter((f) => { const k = `${f.page}${f.detail}`; return !seen.has(k) && seen.add(k); }), `Name, address and phone agree in ${u.length} places on ${new Set(u.map((x) => x.page)).size} pages`, { home: s.home });
  },
  'AEO-LOCAL-SCHEMA'(s) {
    if (!s.local) return skip('This is not a business with local customers.'); const l = merged(s.nodes.filter((x) => isLocal(x.node) && !(x.parent && !has(x.node, 'address')))); if (!l.length) return report([warn('low', s.home, 'No page carries readable data of the type LocalBusiness')], '', { site: true });
    const score = (x) => [!has(x.node, 'name') || !has(x.node, 'address'), !has(x.node, 'telephone') || !(has(x.node, 'openingHours') || has(x.node, 'openingHoursSpecification'))], best = l.map((x) => [x, score(x)]).sort((a, b) => a[1][0] * 2 + a[1][1] - (b[1][0] * 2 + b[1][1]))[0], [x, [a, b]] = best, name = quote(x.node.name || x.types[0], 60);
    if (a) return report([fail('low', x.page, `The business data ${name} lack ${['name', 'address'].filter((k) => !has(x.node, k)).join(' and ')}`)], '', { site: true });
    if (b) return report([warn('low', x.page, `The business data ${name} lack ${[!has(x.node, 'telephone') && 'the phone number', !(has(x.node, 'openingHours') || has(x.node, 'openingHoursSpecification')) && 'the opening hours'].filter(Boolean).join(' and ')}`)], '', { site: true });
    return pass(`${x.types[0]} ${name} with name, address, phone and hours`, x.page);
  },
};
