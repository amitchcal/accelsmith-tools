// The way "Own words": no AI at all. The client's own sentences are placed into pages with fixed headings.
import { pack } from './bank.mjs';
import { usable, clauses } from './facts.mjs';
import { wordCount, pageText } from './textchecks.mjs';

const tidy = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const sentences = (t) => String(t ?? '').split(/(?<=[.!?])\s+|\n+/).map(tidy).filter(Boolean);
const dot = (s) => (s && !/[.!?]$/.test(s) ? `${s}.` : s);
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const cut = (s, n) => { s = tidy(s); if (s.length <= n) return s; const x = s.slice(0, n + 1).replace(/\s+\S*$/, ''); return x.replace(/[,;:\s]+$/, ''); };

export function questionsAndAnswers(text) {
  const out = [];
  for (const s of sentences(text)) { if (s.endsWith('?')) out.push({ title: s, text: '' }); else if (out.length) out.at(-1).text = tidy(`${out.at(-1).text} ${s}`); }
  return out.filter((x) => x.text);
}
function fitTitle(topic, name, city) {
  if (Array.isArray(topic)) { for (const t of topic) { const x = `${t} | ${name}`; if (x.length <= 60 && x.length >= 30) return x; } topic = topic.at(-1); }
  const tries = [`${topic} | ${name}`, `${topic} in ${city} | ${name}`, `${topic}: ${name}, ${city}`, `${topic} at ${name} in ${city}`, `${name}: ${topic}`];
  return tries.find((t) => t.length >= 30 && t.length <= 60 && !t.includes('undefined')) || cut(`${topic} | ${name}`, 60).padEnd(30, ' ').trim();
}
function describe(...texts) {
  let d = ''; for (const t of texts) for (const s of sentences(t)) { const n = tidy(`${d} ${dot(s)}`); if (n.length > 158) { if (d.length >= 70) return d; const c = cut(n, 156); return dot(c); } d = n; if (d.length >= 110) return d; }
  return d;
}

export function ownPlanAndContent({ p, set }) {
  const u = usable(set), pk = pack(p.data.pack), b = set.business, id = pk.id;
  const val = (x) => u.get(x)?.value ?? '', txt = (x) => (typeof val(x) === 'string' ? val(x) : u.get(x)?.text || ''), rowsOf = (x) => (Array.isArray(val(x)) ? val(x).filter((v) => v && typeof v === 'object' && v.name) : []);
  const has = (...x) => x.filter((i) => u.get(i)?.text), city = b.city || '', phrases = clauses(txt('J5')).filter((c) => c.length < 45);
  const action = { 'Fill in the enquiry form': 'form', Call: 'call', 'Send a WhatsApp message': 'whatsapp', 'Book a meeting': 'meeting', 'Send an email': 'email' }[val('B6')] || 'form';
  const services = rowsOf('C1'), people = rowsOf('D1'), first = sentences(txt('A3'))[0] || b.name;
  const branchId = u.has(`${id}3`) && id === 'SAL' ? 'SAL3' : id === 'FOD' ? 'FOD2' : id === 'GEN' ? 'GEN2' : '', branches = branchId ? rowsOf(branchId) : [];
  const priceShown = !/^No/.test(txt('C5')), priceId = { SAL: 'SAL1', FOD: 'FOD3' }[id], prices = priceId ? rowsOf(priceId) : [];
  const projectId = { REA: 'REA3', INT: 'INT3' }[id], projects = projectId ? rowsOf(projectId) : [];
  const sec = (sid, type, source, o) => ({ id: sid, type, layout: 'a', heading: '', text: [], items: [], button: null, source, state: 'confirmed', ...o });
  const priceDate = /(\d{1,2}\s+[A-Z][a-z]+\s+(?:19|20)\d\d)/.exec(u.get('C5')?.text || '')?.[1];
  const ask = { label: { form: 'Send an enquiry', call: 'Call us', whatsapp: 'Write to us on WhatsApp', meeting: 'Ask for a meeting', email: 'Write us an email' }[action], to: '/contact/' };
  const listText = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').join(', ') : v);

  const S = {
    services: () => services.length && sec('services', 'services', ['C1'], { heading: 'What do we do for you?', text: [dot(services.map((s, i) => low(s.name, i)).join(', '))], items: services.map((s) => ({ title: tidy(s.name), text: dot(tidy(s.what)), extra: tidy(s.how), price: '', picture: '' })) }),
    servicesLong: () => services.length && sec('service-details', 'services', ['C1'], { layout: 'c', heading: 'Which service do you need?', text: [`We offer ${services.map((s) => s.name.charAt(0).toLowerCase() + s.name.slice(1)).join(', ')}.`], items: services.map((s) => ({ title: tidy(s.name), text: [dot(tidy(s.what)), s.who && `For: ${dot(tidy(s.who))}`, s.eg && dot(tidy(s.eg))].filter(Boolean).join(' '), extra: tidy(s.how), price: '', picture: '' })) }),
    why: () => u.get('B3')?.text && sec('why', 'text', ['B3'], { layout: 'b', heading: `Why ${b.name}`, text: [txt('B3')] }),
    when: () => u.get('B2')?.text && sec('when', 'text', ['B2', 'B1'], { layout: 'b', heading: 'When people come to us', text: [dot(txt('B2')), ...(txt('B1') ? [dot(txt('B1'))] : [])] }),
    steps: () => { const c = txt('C3').split(/[,;]\s+(?:and\s+)?|\.\s+|\sand then\s/).map(tidy).filter((x) => x.length > 3); return c.length > 1 && sec('steps', 'steps', ['C3'], { heading: 'How it works', items: c.map((x) => ({ title: cap(x.replace(/[.]$/, '').replace(/^and\s+/, '')), text: '', extra: '', price: '', picture: '' })) }); },
    prices: () => prices.length && priceShown && sec('prices', priceId === 'FOD3' ? 'menu' : 'price_list', [priceId, 'C5'], { heading: priceId === 'FOD3' ? 'The menu' : 'What does it cost?', text: [priceDate ? `Prices as set on ${priceDate}.` : '[[TO CONFIRM: date on which the prices were set (C5)]]'], items: prices.map((x) => ({ title: tidy(x.name), text: tidy(x.for || x.what), extra: tidy(x.time || x.kind), price: tidy(x.price) || 'Ask us', picture: '' })) }),
    projects: () => projects.length && sec('projects', 'projects', [projectId], { heading: 'Our projects', items: projects.map((x) => ({ title: tidy(x.name), text: [x.place, x.type, x.scope, x.units, x.size && `${x.size}`, x.reg && `Registration ${x.reg}`].filter(Boolean).map((t) => dot(tidy(t))).join(' '), extra: tidy(x.status || x.time), price: priceShown ? tidy(x.price || x.budget) : '', picture: '' })) }),
    story: () => u.get('A4')?.text && sec('story', 'text', ['A4', 'A3'], { layout: 'b', heading: 'How it began', text: sentences(txt('A4')).length > 4 ? [sentences(txt('A4')).slice(0, 3).join(' '), sentences(txt('A4')).slice(3).join(' ')] : [txt('A4')] }),
    who: () => sec('who', 'text', ['A2', 'A3', ...has('A6')], { layout: 'b', heading: `Who is ${b.name}?`, text: [txt('A3'), ...(txt('A6') ? [dot(txt('A6'))] : [])] }),
    people: () => people.length && sec('people', 'people', ['D1'], { heading: 'The people you meet', items: people.map((x) => { const [n, ...r] = tidy(x.name).split(/,\s*/); return { title: n, extra: cap(r.join(', ')), text: [x.bg, x.spec && `Special skill: ${x.spec}`, x.cert].filter(Boolean).map((t) => dot(cap(tidy(t)))).join(' '), price: '', picture: '' }; }) }),
    proof: () => { const items = txt('E1').split(/\s\/\s|\n+/).map(tidy).filter(Boolean); return items.length && sec('stories', 'proof', ['E1'], { layout: 'c', heading: 'What we have done', items: items.map((t) => ({ title: '', text: dot(t), extra: '', price: '', picture: '' })) }); },
    care: () => u.get('SAL7')?.text && sec('care', 'text', ['SAL7'], { layout: 'b', heading: 'How we keep things clean', text: [txt('SAL7')] }),
    trade: () => { const q = pk.questions.filter((x) => x.type === 'long' && !['SAL7', 'SAL11', 'SAL12', 'SAL6', 'REA2', 'REA12', 'INT11'].includes(x.id) && u.get(x.id)?.text); return q.length && sec('more', 'faq', q.map((x) => x.id), { layout: 'b', heading: 'Good to know', items: q.map((x) => ({ title: x.label, text: dot(txt(x.id)), extra: '', price: '', picture: '' })) }); },
    faq: () => { const q = questionsAndAnswers(txt('B4')); return q.length && sec('questions', 'faq', ['B4'], { heading: 'Questions people ask', items: q.map((x) => ({ ...x, extra: '', price: '', picture: '' })) }); },
    rules: () => { const r = ['SAL12', 'INT11'].find((x) => u.get(x)?.text); return r && sec('before', 'text', [r], { layout: 'b', heading: 'What should you know before you come?', text: [txt(r)] }); },
    branches: () => branches.length && sec('branches', 'branches', [branchId], { heading: branches.length > 1 ? 'Our addresses' : 'Where to find us', items: branches.map((x) => ({ title: tidy(x.name), text: tidy(x.address), extra: [x.phone, x.hours].filter(Boolean).map(tidy).join(' | '), price: '', picture: '' })) }),
    training: () => u.get('C4')?.text && sec('training', 'training', ['C4'], { layout: 'b', heading: 'Training', text: [txt('C4')] }),
    contact: () => sec('contact-details', 'contact', ['H1', ...has('H3')], { heading: 'How can you reach us?', text: [dot(txt('H1'))] }),
    next: (why) => sec(`next-${why}`, 'call_to_action', ['B6', ...has('A6')], { heading: 'Tell us what you need', text: [`${b.name}${city ? `, ${city}` : ''}.`], button: ask }),
  };
  const page = (address, name, topic, phrase, purpose, sections, extra = {}) => ({ address, name, purpose, phrase: phrase || '', title: fitTitle(extra.topics || topic, b.name, city), description: '', headline: '', h1: topic, next_action: action, sections: sections.map((f) => f).filter(Boolean), ...extra });
  const lead = tidy(txt('C2')).split(/[,.]/)[0] || services[0]?.name || pk.name, low = (n, i) => (i && !/^\p{Lu}{2}/u.test(n) ? n.charAt(0).toLowerCase() + n.slice(1) : n), H = `${services.slice(0, 3).map((s, i) => low(s.name, i)).join(', ').replace(/, ([^,]*)$/, ' and $1')}${city ? ` in ${city}` : ''}`;
  const short = [...clauses(txt('B3')), ...clauses(txt('A3'))].flatMap((c) => [c, c.split(/ and | so that | because /)[0]]).find((c) => c.split(' ').length > 2 && c.split(' ').length <= 9);
  const headline = cap(short || `${b.name}${city ? `, ${city}` : ''}`);
  const wanted = String(listText(val('F1')) || '');
  let pages = [
    page('/', 'Home', cut(H || first, 70), phrases[0], 'Say who this is, what is offered and where', [sec('opening', 'hero', ['A3', 'B3', ...has('A6'), 'C1'], { text: [describe(txt('A3'))], button: ask }), S.services(), S.why(), S.when(), S.next('home')], { headline, topics: [H, `${services.slice(0, 2).map((x) => x.name).join(' and ')}${city ? ` in ${city}` : ''}`, `${lead}${city ? ` in ${city}` : ''}`, services.slice(0, 2).map((x) => x.name).join(' and '), lead] }),
    page('/services/', prices.length && priceShown ? 'Services and prices' : 'Services', prices.length && priceShown ? 'Services and prices' : 'Our services', '', 'Explain each service', [S.servicesLong(), S.prices(), S.steps(), S.training(), S.next('services')]),
    projects.length ? page('/projects/', 'Projects', 'Our projects', '', 'Show the work', [S.projects(), S.next('projects')]) : null,
    page('/about/', 'About', `About ${b.name}`, '', 'Who runs it, where, for whom', [S.who(), S.story(), S.people(), S.proof(), S.care(), S.next('about')]),
    page('/faq/', 'Questions', 'Questions and answers', '', 'Answer doubts before the first call', [S.faq(), S.trade(), S.rules(), S.next('faq')]),
    page('/contact/', 'Contact', `Contact ${b.name}`, '', 'Make it easy to get in touch', [S.contact(), S.branches()]),
  ].filter(Boolean).filter((x) => x.sections.some((s) => !['call_to_action'].includes(s.type)));
  const merged = [], limit = Number(p.data.pages) || 99;
  const fold = (from) => { const x = pages.find((q) => q.address === from), to = pages.find((q) => q.address === '/services/') || pages[0]; if (!x || x === to) return; to.sections.splice(to.sections.length - 1, 0, ...x.sections.filter((s) => s.type !== 'call_to_action')); pages = pages.filter((q) => q !== x); merged.push(`${x.name} is part of ${to.name}, because there is little to say or the agreed number of pages is reached.`); };
  for (const a of ['/faq/', '/projects/']) { const x = pages.find((q) => q.address === a); if (x && (wordCount(pageText(x)) < 200 || pages.length > limit)) fold(a); }
  for (const x of pages) delete x.topics;
  for (const x of pages) x.description = describe(...(x.address === '/contact/' ? [`Contact ${b.name}${city ? ` in ${city}` : ''}. ${txt('H1')}`] : x.address === '/' ? [txt('A3'), txt('A6')] : [`${b.name}${city ? `, ${city}` : ''}. ${pageText({ ...x, headline: '', h1: '' }).split('\n').filter((l) => l.split(' ').length > 5).join(' ')}`]));
  const titles = new Set(); for (const x of pages) { if (titles.has(x.title)) x.title = cut(`${x.name} | ${b.name}`, 60); titles.add(x.title); }
  const fields = (Array.isArray(val('H2')) ? val('H2') : ['Name', 'Phone', 'Message']).map(fieldFor);
  const content = { contract: 'site-content/1.0', pages, form: { fields, success: `Thank you. ${b.name} has received your message.`, error: 'The message could not be sent. Please call us or write on WhatsApp.', consent: `I agree that ${b.name} uses these details to answer me.` },
    auto_reply: { subject: `We have received your message`, body: `Thank you for writing to ${b.name}.\n\nWe have received your message and will answer you.${b.phone ? ` If it is urgent, please call ${b.phone}.` : ''}\n\n${b.name}` },
    drafted: [{ what: 'Automatic reply', id: 'H4' }], follow_ups: [], later: later(u), polish: true };
  const plan = { headlines: [{ headline, support: describe(txt('A3')), reason: 'Made from the client’s own words.', source: ['B1', 'B2', 'C2'].filter((x) => u.has(x)) }], chosen: 0, look: { idea: pk.picture_ideas?.[0] || '' },
    pages: pages.map((x) => ({ address: x.address, name: x.name, purpose: x.purpose, phrase: x.phrase, next_action: x.next_action, sections: x.sections.map((s) => ({ type: s.type, heading: s.heading, source: s.source })) })), merged, later: later(u), wanted, lead };
  return { plan, content };
}
export const fieldFor = (label) => { const t = /email/i.test(label) ? 'email' : /phone|mobile|whatsapp/i.test(label) ? 'tel' : /message|question/i.test(label) ? 'textarea' : /date/i.test(label) ? 'date' : /service/i.test(label) ? 'select' : 'text'; return { label, type: t, required: /^(name|phone|email|message)$/i.test(label), options: [] }; };
export const later = (u) => { const t = u.get('F5')?.text; return t ? [{ what: t, source: 'F5' }] : []; };
