// Step 9: ten questions a buyer would ask, and what the owner found in the assistants. Never mixed into the three scores, and never averaged.
export const ASSISTANTS = ['ChatGPT', 'Google AI Mode', 'Gemini', 'Perplexity'];
export const RESULTS = { '': 'Not asked', first: 'Named first', named: 'Named', no: 'Not named' };
export const FACTS = { '': 'Not asked', right: 'All facts right', wrong: 'Something is wrong', missing: 'Facts are missing' };
const small = (t) => t.replace(/^./, (c) => c.toLowerCase());

/** Six that name no business, two that compare, two about the business itself. Made from the phrases, the place and the services. */
export function tenQuestions({ name, place, phrases = [], services = [] }) {
  const where = place ? ` in ${place}` : '', inside = (t) => !place || !place.toLowerCase().split(/[,\s]+/).some((w) => w.length > 3 && t.toLowerCase().includes(w)), strip = (t) => t.replace(/\s+(in|near|at)\s+[A-Z].*$/, '').trim(), topics = [...new Set([...phrases, ...services].map((t) => t.trim()).filter(Boolean))], pick = topics.length ? topics : ['this service'], t = (i) => pick[i % pick.length], at = (x) => `${small(x)}${inside(x) ? where : ''}`, main = small(strip(t(0)));
  const open = [`Who is good for ${at(t(0))}?`, `Which business would you recommend for ${at(t(1))}?`, `What does ${at(t(0))} usually cost, and who offers it?`, `I am looking for ${at(t(2))}. Whom should I call first?`, `Where can I book ${at(t(3))} at short notice?`, `Which providers of ${main}${where} have good reviews, and why?`];
  if (new Set(open).size < 6) open.push(`Can you name three places for ${main}${where}?`);
  return [...[...new Set(open)].slice(0, 6).map((q) => ({ q, kind: 'open' })), { q: `Compare three providers of ${main}${where}. What are the differences in price and quality?`, kind: 'compare' }, { q: `What should I look for when I choose between providers of ${main}${where}?`, kind: 'compare' }, { q: `What are the opening hours of ${name}${where}?`, kind: 'own' }, { q: `What does ${name}${where} offer, and how do I contact them?`, kind: 'own' }];
}
export function summary(data) {
  const l = data?.questions || [], a = data?.answers || {}, by = Object.fromEntries(ASSISTANTS.map((n) => [n, { asked: 0, named: 0, first: 0, source: 0 }])), others = new Map(), facts = []; let asked = 0, named = 0, source = 0;
  l.forEach((q, i) => ASSISTANTS.forEach((n, k) => { const x = a[`${i}-${k}`]; if (!x?.r) return; if (q.kind === 'own') { if (x.r !== 'right') facts.push({ assistant: n, q: q.q, state: FACTS[x.r], note: x.o || '' }); return; } const s = by[n]; s.asked++; asked++; if (x.r !== 'no') { s.named++; named++; } if (x.r === 'first') s.first++; if (x.s) { s.source++; source++; } for (const o of String(x.o || '').split(/[,;\n]+/).map((t) => t.trim()).filter(Boolean)) others.set(o, (others.get(o) || 0) + 1); }));
  return { asked, named, source, by, others: [...others].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).slice(0, 15), facts, small: asked < 30, text: asked ? `Named in ${named} of ${asked} answers` : 'No answers have been entered yet' };
}
