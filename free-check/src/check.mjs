// The rules of a check: scoring, texts, and what must be right before a page is made.
// This file runs in the browser and in Node. It touches no page and no file.

export const KINDS = { score: 'Score from 0 to 100', match: 'One of several results', amount: 'A number, such as hours or a size' };
export const ENDINGS = { buy: 'Buy on your own checkout', enquiry: 'Enquiry by WhatsApp or email', form: 'Copy the result into a form', store: 'Products in a shop', page: 'Read a page of yours first (affiliate)' };

const sum = (list) => list.reduce((a, b) => a + b, 0);
const round = (n) => (Math.abs(n) < 10 ? Math.round(n * 10) / 10 : Math.round(n));

/** Most points a question can give. Questions without points do not count. */
export const most = (q) => Math.max(0, ...(q.answers || []).map((a) => a.points || 0));
export const counts = (offer, q) => offer.kind === 'score' && !q.info && most(q) > 0;

/**
 * answers: { questionId: index of the answer, or the number that was typed }
 */
export function result(offer, answers) {
  const picked = offer.questions.map((q) => ({ q, a: q.type === 'number' ? { value: Number(answers[q.id]) || 0 } : (q.answers || [])[answers[q.id]] })).filter((x) => x.a);
  const r = { kind: offer.kind, stops: picked.map((x) => x.a.stop).filter(Boolean), says: picked.map((x) => x.a.say).filter(Boolean), route: null, weak: [], values: {} };

  if (offer.kind === 'score') {
    const counted = picked.filter((x) => counts(offer, x.q));
    const top = sum(counted.map((x) => most(x.q)));
    r.score = top ? Math.round((100 * sum(counted.map((x) => x.a.points || 0))) / top) : 0;
    r.values.score = `${r.score} of 100`;
    r.weak = counted.filter((x) => (x.a.points || 0) < most(x.q)).sort((x, y) => (x.a.points || 0) / most(x.q) - (y.a.points || 0) / most(y.q)).slice(0, 3);
  }
  if (offer.kind === 'amount') {
    const numbers = picked.filter((x) => typeof x.a.value === 'number');
    const total = sum(numbers.map((x) => x.a.value));
    const set = offer.amount || {};
    const range = picked.map((x) => x.a).find((a) => a.low || a.high) || {};
    const low = range.low || set.low, high = range.high || set.high;
    r.total = total;
    r.values.total = String(round(total));
    if (set.perYear) { r.values.year = String(round(total * set.perYear)); if (set.hoursPerDay) r.values.days = String(round((total * set.perYear) / set.hoursPerDay)); }
    if (low) r.values.low = String(Math.round(total * low));
    if (high) r.values.high = String(Math.round(total * high));
    r.weak = numbers.filter((x) => x.a.value > 0 && x.q.fix).sort((x, y) => y.a.value - x.a.value).slice(0, 3);
  }
  if (offer.kind === 'match') {
    const votes = Object.fromEntries((offer.outcomes || []).map((o) => [o.key, 0]));
    for (const { a } of picked) if (a.to in votes) votes[a.to] += a.points || 1;
    r.votes = votes;
    r.outcome = (offer.outcomes || []).reduce((best, o) => (!best || votes[o.key] > votes[best.key] ? o : best), null);
  } else {
    r.route = picked.map((x) => x.a.to).find(Boolean) || null;
    const level = offer.kind === 'score' ? r.score : r.total;
    r.band = [...(offer.bands || [])].sort((a, b) => a.from - b.from).filter((b) => level >= b.from).pop() || (offer.bands || [])[0];
  }
  const head = r.outcome || r.band || {};
  r.title = fill(head.title, r.values);
  r.text = fill(head.text, r.values);
  r.next = { ...offer.next, ...((offer.next && offer.next.routes && offer.next.routes[r.route]) || {}) };
  return r;
}

export const fill = (text, values) => String(text || '').replace(/\{(\w+)\}/g, (all, key) => (key in values ? values[key] : all));

/** The message a visitor can send. They see it and can change it before it goes. */
export function message(offer, r, from) {
  const out = [`Your check: ${offer.title}`, `My result: ${r.title}${offer.kind === 'score' ? ` (${r.values.score})` : ''}`];
  if (r.weak.length) out.push(`${offer.kind === 'score' ? 'To improve' : 'Largest first'}: ${r.weak.map((w) => w.q.topic + (offer.kind === 'amount' ? ` (about ${w.a.value} ${offer.amount.unit})` : '')).join('; ')}`);
  if (from) out.push(`Came from: ${from}`);
  if (offer.next.message) out.push('', offer.next.message);
  return out.join('\n');
}

/** A name in the address, such as ?from=dana, kept short and harmless. */
export const source = (query) => { const m = /[?&](?:from|ref)=([A-Za-z0-9_-]{1,40})(?:&|$)/.exec(String(query || '')); return m ? m[1] : ''; };
export function withSource(link, from) {
  if (!from || !/^https:/.test(link || '')) return link;
  const [base, hash] = link.split('#');
  return `${base}${base.includes('?') ? '&' : '?'}ref=${from}${hash === undefined ? '' : `#${hash}`}`;
}

const web = (s) => /^https:\/\/[^\s"<>]+$/.test(s || '');
const email = (s) => /^[^\s@"<>]+@[^\s@"<>]+\.[a-z]{2,}$/i.test(s || '');

/**
 * wrong: the page cannot be made. open: a trial page is possible, a live page is not. hints: worth a look.
 */
export function inspect(offer, brand) {
  const wrong = [], open = [], hints = [];
  const no = (ok, list, text) => { if (!ok) list.push(text); };
  no(/^[a-z0-9][a-z0-9-]{1,48}$/.test(offer.id || ''), wrong, 'The short name may only hold small letters, digits and hyphens.');
  no(offer.kind in KINDS, wrong, 'Choose how the result is worked out.');
  no(offer.title, wrong, 'The title is missing.');
  const qs = Array.isArray(offer.questions) ? offer.questions : [];
  no(qs.length >= 3, wrong, 'A check needs at least three questions.');
  no(qs.length <= 12, hints, 'More than 12 questions. Most people will not finish.');
  no(new Set(qs.map((q) => q.id)).size === qs.length, wrong, 'Two questions have the same id.');
  qs.forEach((q, i) => {
    const n = `Question ${i + 1}`;
    no(q.ask, wrong, `${n} has no text.`);
    if (q.type === 'number') { no(Number(q.max) > Number(q.min), wrong, `${n}: the largest number must be above the smallest.`); return; }
    no((q.answers || []).length >= 2, wrong, `${n} needs at least two answers.`);
    (q.answers || []).forEach((a, j) => no(a.text, wrong, `${n}, answer ${j + 1} is empty.`));
    if (counts(offer, q)) {
      no((q.answers || []).some((a) => !a.points), hints, `${n}: no answer gives 0 points, so the score can never reach 0.`);
      no(q.why && q.fix, wrong, `${n}: write why it matters and what to do first. Visitors see both when this is a weak answer.`);
    }
    if (offer.kind === 'match') (q.answers || []).forEach((a) => no(!a.to || (offer.outcomes || []).some((o) => o.key === a.to), wrong, `${n}: an answer points to a result "${a.to}" that does not exist.`));
    else (q.answers || []).forEach((a) => no(!a.to || (offer.next && offer.next.routes && a.to in offer.next.routes), wrong, `${n}: an answer points to a next step "${a.to}" that does not exist.`));
  });
  if (offer.kind === 'score') no(qs.some((q) => counts(offer, q)), wrong, 'No question gives points.');
  if (offer.kind === 'match') { no((offer.outcomes || []).length >= 2, wrong, 'This kind needs at least two results.'); (offer.outcomes || []).forEach((o) => no(qs.some((q) => (q.answers || []).some((a) => a.to === o.key)), wrong, `No answer leads to the result "${o.title || o.key}".`)); }
  else no((offer.bands || []).some((b) => b.from === 0) && offer.bands.every((b) => b.title), wrong, 'The results must start at 0, and each needs a title.');
  const next = offer.next || {};
  no(next.ending in ENDINGS, wrong, 'Choose how the check ends.');
  no(next.title && next.button, wrong, 'The next step needs a title and a button text.');
  for (const link of [next.link, ...Object.values(next.routes || {}).map((r) => r.link)]) no(!link || web(link), wrong, `"${link}" is not a full address. It must start with https://`);
  if (next.ending === 'page') no(next.disclosure, wrong, 'An affiliate check must say that you earn a commission.');

  if (!brand) { wrong.push('Choose a business for this check.'); return { wrong, open, hints }; }
  no(brand.name && brand.legal, open, 'Enter the name of the business and its legal owner.');
  no(email(brand.email), open, 'Enter the email address of the business. Visitors must be able to reach you.');
  no(web(brand.privacy), open, 'Enter the address of the privacy page on your site.');
  no(!brand.whatsapp || /^[1-9]\d{9,14}$/.test(brand.whatsapp), wrong, 'The WhatsApp number must be digits only, with the country code, such as 919800000000.');
  no(!brand.list || web(brand.list), wrong, 'The address of the email list must start with https://');
  no(!brand.counter || /^[a-z0-9-]+$/.test(brand.counter), wrong, 'The counter name may only hold small letters, digits and hyphens.');
  if (['store', 'page', 'form'].includes(next.ending)) no(next.link, open, 'Enter the address the button leads to.');
  if (next.ending === 'buy' && !next.link) hints.push('No checkout address yet. The page says "not on sale yet" and lets people ask to be told. That is right while you test.');
  if (!brand.counter) hints.push('No counter set. You will not see how many people start and finish.');
  if (!brand.list) hints.push('No email list set. The page then shows no email box.');
  const all = JSON.stringify([offer.title, offer.lead, qs, offer.bands, offer.outcomes, next]).toLowerCase();
  for (const word of ['guarantee', 'risk-free', '100%', 'last chance', 'only today']) no(!all.includes(word), hints, `The text contains "${word}". Use it only if it is exactly true.`);
  return { wrong, open, hints };
}
