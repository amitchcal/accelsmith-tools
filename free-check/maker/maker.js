// The screen where checks are written. Every change is saved by itself and shown in the preview.
import { ENDINGS, KINDS, inspect } from '/check.mjs';

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null && v !== false) k.startsWith('on') ? n.addEventListener(k.slice(2), v) : n.setAttribute(k, v === true ? '' : v); n.append(...kids.flat(3).filter((x) => x !== null && x !== undefined && x !== false)); return n; };
const api = async (method, url, value) => { const r = await fetch(url, { method, headers: value ? { 'content-type': 'application/json' } : {}, body: value && JSON.stringify(value) }); const d = await r.json(); if (!r.ok) throw new Error(d.error); return d; };
const TABS = { start: 'Start', questions: 'Questions', result: 'Result', next: 'Next step', posts: 'Posts and messages', business: 'Business', finish: 'Finish' };
let offers = [], brands = {}, offer = null, tab = 'start', at = 0, timer = null, saving = Promise.resolve();

const look = () => { if (offer) { $('#frame').src = `/try/${offer.id}?t=${Date.now()}`; $('#large').href = `/try/${offer.id}`; } };
const say = (text, bad) => { const s = $('.saved'); if (s) { s.textContent = text; s.classList.toggle('bad', Boolean(bad)); } };
// Saved half a second after the last change. Only one save runs at a time, so an older text never lands on a newer one.
function changed(what = 'offer') {
  say('Saving');
  clearTimeout(timer);
  const job = what === 'brands' ? () => api('PUT', '/brands', brands) : ((o) => () => api('PUT', `/offer/${o.id}`, o))(offer);
  timer = setTimeout(() => { timer = null; saving = saving.then(job).then(() => { say('Saved'); look(); tabs(); list(); }).catch((e) => say(`Not saved: ${e.message}`, true)); }, 500);
  flush.job = job;
}
async function flush() { if (timer) { clearTimeout(timer); timer = null; saving = saving.then(flush.job).catch((e) => say(`Not saved: ${e.message}`, true)); } await saving; }

const field = (o, key, label, { rows, help, width = 12, type = 'text', options, lines, number, what, redraw } = {}) => {
  const value = lines ? (o[key] || []).join('\n') : o[key] ?? '';
  const input = options ? el('select', {}, Object.entries(options).map(([v, t]) => el('option', { value: v, selected: v === String(value) }, t))) : rows ? el('textarea', { rows }) : el('input', { type, ...(number ? { type: 'number', step: 'any' } : {}) });
  if (!options) input.value = value;
  input.addEventListener('input', () => { const v = input.value; if (lines) o[key] = v.split('\n').filter((l, i, all) => l.trim() || i < all.length - 1); else if (number) { if (v === '') delete o[key]; else o[key] = Number(v); } else if (v === '' && !['title', 'ask', 'topic', 'text', 'link'].includes(key)) delete o[key]; else o[key] = v; changed(what); if (redraw) draw(); });
  return el('label', { class: `w${width}` }, label, help && el('small', {}, help), input);
};

function list() {
  $('#list').replaceChildren(...['products', 'services'].flatMap((v) => [el('h2', {}, v === 'products' ? 'Products' : 'Coaching and services'), ...offers.filter((o) => o.version === v).map((o) => el('button', { type: 'button', 'aria-current': offer && o.id === offer.id ? 'true' : undefined, onclick: () => open(o.id) }, o.offer || o.title, el('small', {}, (brands[o.brand] || {}).name || 'No business yet')))]));
}
function tabs() {
  const s = inspect(offer, brands[offer.brand]), left = s.wrong.length + s.open.length;
  $('#tabs').replaceChildren(...Object.entries(TABS).map(([k, t]) => el('button', { role: 'tab', type: 'button', 'aria-selected': String(k === tab), onclick: () => { tab = k; draw(); $('#pane').scrollTop = 0; } }, t, k === 'finish' && el('span', { class: `n ${left ? '' : 'ok'}`, 'aria-label': left ? `${left} open` : 'ready' }, left || '\u2713'))));
}
async function open(id, t = 'start') { await flush(); offer = offers.find((o) => o.id === id); tab = t; at = 0; location.hash = id; draw(); look(); list(); }

const panes = {
  start: () => el('div', { class: 'grid' },
    field(offer, 'offer', 'What you offer', { width: 6, help: 'Only you see this name.' }),
    field(offer, 'brand', 'Business', { width: 3, help: 'Sets name, colours, contact.', options: Object.fromEntries(Object.entries(brands).map(([k, b]) => [k, b.name])) }),
    field(offer, 'version', 'Version', { width: 3, help: 'Where it stands in the list.', options: { products: 'Products', services: 'Services' } }),
    field(offer, 'title', 'The question on top', { help: 'One question the buyer already asks. Under ten words.' }),
    field(offer, 'lead', 'What they get', { rows: 2, help: 'How many taps, and what they see at the end.' }),
    field(offer, 'audience', 'Who it is for', { width: 6 }),
    field(offer, 'kind', 'How the result is worked out', { width: 6, options: KINDS, redraw: true }),
    el('div', { class: 'box w12' }, el('h3', {}, 'Does a check suit this offer?'), field(offer, 'fit', '', { rows: 4 }))),

  questions: () => {
    const qs = offer.questions; at = Math.min(at, qs.length - 1); const q = qs[at];
    const move = (d) => { const [x] = qs.splice(at, 1); at += d; qs.splice(at, 0, x); changed(); draw(); };
    const targets = offer.kind === 'match' ? Object.fromEntries((offer.outcomes || []).map((o) => [o.key, o.title || o.key])) : Object.fromEntries(Object.keys((offer.next || {}).routes || {}).map((k) => [k, k]));
    const asNumber = offer.kind === 'score' ? ['points', 'Points'] : offer.kind === 'amount' ? ['value', 'Counts as'] : ['points', 'Weight'];
    const cell = (a, k, props) => { const i = el('input', { 'aria-label': props.label, ...props }); i.value = a[k] ?? ''; i.addEventListener('input', () => { if (i.value === '' && k !== 'text') delete a[k]; else a[k] = props.type === 'number' ? Number(i.value) : i.value; changed(); }); return i; };
    return el('div', {},
      el('div', { class: 'chips' }, qs.map((x, i) => el('button', { type: 'button', 'aria-pressed': String(i === at), 'aria-label': `Question ${i + 1}: ${x.topic || x.ask}`, onclick: () => { at = i; draw(); } }, i + 1)), el('button', { type: 'button', onclick: () => { let n = qs.length + 1; while (qs.some((x) => x.id === `q${n}`)) n += 1; qs.push({ id: `q${n}`, topic: '', ask: '', why: '', fix: '', answers: [{ text: '', points: 3 }, { text: '', points: 0 }] }); at = qs.length - 1; changed(); draw(); } }, 'Add a question'),
        el('button', { type: 'button', disabled: at === 0, onclick: () => move(-1) }, 'Earlier'), el('button', { type: 'button', disabled: at === qs.length - 1, onclick: () => move(1) }, 'Later'), el('button', { type: 'button', disabled: qs.length <= 1, onclick: () => { qs.splice(at, 1); changed(); draw(); } }, 'Remove')),
      el('div', { class: 'grid' },
        field(q, 'topic', 'Short name', { width: 3 }), field(q, 'ask', 'Question', { width: 9 }),
        q.type === 'number' ? [field(q, 'unit', 'Unit', { width: 3 }), field(q, 'min', 'Smallest', { width: 3, number: true }), field(q, 'max', 'Largest', { width: 3, number: true }), field(q, 'hint', 'Help under the question', { width: 12 })]
          : el('div', { class: 'answers w12' }, el('div', { class: 'answer ahead' }, el('span', {}, 'Answers'), el('span', {}, Object.keys(targets).length ? (offer.kind === 'match' ? 'Speaks for' : 'Next step') : ''), el('span', {}, asNumber[1]), ''),
            q.answers.map((a, i) => el('div', { class: 'answer' }, cell(a, 'text', { label: `Answer ${i + 1}` }),
              Object.keys(targets).length ? (() => { const s = el('select', { 'aria-label': `Answer ${i + 1} leads to` }, el('option', { value: '' }, 'Nothing special'), Object.entries(targets).map(([v, t]) => el('option', { value: v, selected: a.to === v }, t))); s.addEventListener('input', () => { if (s.value) a.to = s.value; else delete a.to; changed(); }); return s; })() : el('button', { type: 'button', class: 'btn quiet small stopbtn', onclick: () => { a.stop = a.stop || 'This offer is not right for you, because '; changed(); draw(); } }, a.stop ? 'Stops here' : 'Stop here'),
              cell(a, asNumber[0], { type: 'number', step: 'any', label: `${asNumber[1]} for answer ${i + 1}` }), el('button', { type: 'button', class: 'x', 'aria-label': `Remove answer ${i + 1}`, disabled: q.answers.length <= 2, onclick: () => { q.answers.splice(i, 1); changed(); draw(); } }, '\u00d7'),
              'stop' in a && el('label', { class: 'stop' }, 'No sale. The visitor reads this instead:', cell(a, 'stop', { label: 'Text instead of an offer' })), 'say' in a && el('label', { class: 'stop' }, 'Shown under "Good to know":', cell(a, 'say', { label: 'Good to know' })))),
            el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn quiet small', onclick: () => { q.answers.push({ text: '' }); changed(); draw(); } }, 'Add an answer'))),
        offer.kind !== 'match' && q.type !== 'number' && [field(q, 'why', 'Why it matters', { rows: 2, width: 6 }), field(q, 'fix', 'What to do first, free of charge', { rows: 2, width: 6 })]));
  },

  result: () => {
    const rows = offer.kind === 'match' ? (offer.outcomes ||= []) : (offer.bands ||= [{ from: 0, title: '', text: '' }]);
    const s = offer.sample;
    return el('div', {},
      offer.kind === 'amount' && el('div', { class: 'box' }, el('h3', {}, 'The number'), el('p', { class: 'help' }, 'Use {total}, {year}, {days}, {low} and {high} in the texts below.'), el('div', { class: 'grid' }, field((offer.amount ||= { unit: '' }), 'unit', 'Unit', { width: 3 }), field(offer.amount, 'perYear', 'Weeks a year', { width: 3, number: true }), field(offer.amount, 'low', 'Times, low', { width: 3, number: true }), field(offer.amount, 'high', 'Times, high', { width: 3, number: true }))),
      rows.map((r, i) => el('div', { class: 'box' }, el('div', { class: 'grid' }, offer.kind === 'match' ? field(r, 'key', 'Short name', { width: 3 }) : field(r, 'from', offer.kind === 'score' ? 'From score' : 'From', { width: 3, number: true }), field(r, 'title', 'Result', { width: 9 }), field(r, 'text', 'What it means', { rows: 2 }), offer.kind === 'match' && field(r, 'steps', 'What to do, one step a line', { rows: 4, lines: true })), rows.length > 1 && el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn quiet small', onclick: () => { rows.splice(i, 1); changed(); draw(); } }, 'Remove this result')))),
      el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn quiet small', onclick: () => { rows.push(offer.kind === 'match' ? { key: `result${rows.length + 1}`, title: '', text: '', steps: [] } : { from: 50, title: '', text: '' }); changed(); draw(); } }, 'Add a result')),
      el('h2', { style: 'margin-top:20px' }, 'The free page they can use'), s ? el('div', { class: 'grid' }, field(s, 'title', 'Title', { width: 5 }), field(s, 'intro', 'One line about it', { width: 8 }), field(s, 'body', 'The page, one paragraph a line. Start a list line with "- "', { rows: 9, lines: true })) : el('button', { type: 'button', class: 'btn quiet small', onclick: () => { offer.sample = { title: '', intro: '', body: [] }; changed(); draw(); } }, 'Add a free page'));
  },

  next: () => { const n = (offer.next ||= { ending: 'enquiry' }); const routes = Object.entries(n.routes || {});
    return el('div', {}, el('div', { class: 'grid' },
      field(n, 'ending', 'How the check ends', { width: 6, options: ENDINGS, redraw: true }), n.ending === 'buy' && field(n, 'price', 'Price', { width: 3 }), field(n, 'button', 'Words on the button', { width: n.ending === 'buy' ? 3 : 6 }),
      field(n, 'title', 'Headline'), field(n, 'text', 'Text', { rows: 2 }), field(n, 'points', 'What is included, one line each', { rows: 4, lines: true, width: 6 }), field(n, 'note', 'Small print', { rows: 4, width: 6 }),
      field(n, 'link', 'Address it leads to', { width: n.ending === 'enquiry' ? 8 : 12, help: n.ending === 'buy' ? 'The payment link. Empty means "not on sale yet".' : 'Starts with https://' }), n.ending === 'enquiry' && field(n, 'linkLabel', 'Words on that link', { width: 4, help: 'Shown above the message.' }),
      n.ending === 'page' && field(n, 'disclosure', 'That you earn a commission', { rows: 2 }), n.ending === 'enquiry' && field(n, 'message', 'How their message begins')),
    routes.length > 0 && el('h2', { style: 'margin-top:20px' }, 'Different next steps, by answer'), routes.map(([k, r]) => el('details', { class: 'box' }, el('summary', {}, k), el('div', { class: 'grid', style: 'margin-top:10px' }, field(r, 'title', 'Headline', { width: 6 }), field(r, 'linkLabel', 'Words on the link', { width: 6 }), field(r, 'link', 'Address'), field(r, 'text', 'Text', { rows: 2 })))),
    el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn quiet small', onclick: async () => { const k = await question('Another next step', 'A short name, such as salon'); if (k && /^[a-z0-9-]+$/.test(k)) { (n.routes ||= {})[k] = {}; changed(); draw(); } } }, 'Add a next step for one answer'))); },

  posts: () => { const l = (offer.launch ||= {});
    const part = (o, k, label, rows, help) => { const f = field(o, k, label, { rows, help, width: 6 }); const said = el('span', { class: 'said', role: 'status' }); f.classList.remove('w6'); return el('div', { class: 'w6' }, f, el('div', { class: 'row', style: 'margin-top:5px' }, el('button', { type: 'button', class: 'btn quiet small', onclick: async () => { try { await navigator.clipboard.writeText(o[k] || ''); said.textContent = 'Copied'; } catch { said.textContent = 'Select the text and copy it'; } } }, 'Copy'), said)); };
    return el('div', { class: 'grid' }, el('p', { class: 'help w12', style: 'margin:0' }, 'Put the address of the live page where it says [link]. Check every sentence about you: it must be true.'), field(l, 'word', 'Comment word', { width: 3 }), el('div', { class: 'w9' }), part(l, 'instagram', 'Instagram post', 9), part(l, 'facebook', 'Facebook post', 9, 'A real question, without asking for a word.'), part(l, 'first', 'First message, automatic', 5), part(l, 'second', 'Second message, after they reply', 5), part(l, 'linkedin', 'LinkedIn post, by hand', 9), part(l, 'partner', 'Email to a partner', 9), (l.emails || []).map((m, i) => el('div', { class: 'box w12' }, el('div', { class: 'grid' }, el('div', { class: 'w12' }, el('h3', {}, `Email ${i + 1}: ${m.when}`)), field(m, 'subject', 'Subject'), part(m, 'body', 'Text', 9)))));
  },

  business: () => { const b = brands[offer.brand] || {}; const f = (k, label, o) => field(b, k, label, { ...o, what: 'brands' });
    return el('div', { class: 'grid' }, el('p', { class: 'help w12', style: 'margin:0' }, `These details count for every check of ${b.name}. They stay on this computer until you make a page.`), f('name', 'Name', { width: 4 }), f('legal', 'Legal owner and town', { width: 8 }), f('email', 'Email for visitors', { width: 4, help: 'Shown on the page.' }), f('whatsapp', 'WhatsApp number', { width: 4, help: 'Digits only, with 91 in front.' }), f('privacy', 'Privacy page', { width: 4, help: 'Starts with https://' }),
      f('list', 'Address of your email list form', { width: 8, help: 'From your email service. Empty: the page shows no email box.' }), f('counter', 'GoatCounter name', { width: 4, help: 'Empty: nothing is counted.' }),
      Object.entries({ ground: 'Dark area', onGround: 'Text on it', accent: 'Button', onAccent: 'Text on button', paper: 'Page', ink: 'Text' }).map(([k, t]) => field((b.colours ||= {}), k, t, { width: 3, type: 'color', what: 'brands' }))); },

  finish: () => { const s = inspect(offer, brands[offer.brand]), said = el('div', { role: 'status' }); const block = (title, items, cls) => items.length > 0 && el('div', { class: `box ${cls}` }, el('h2', {}, title), el('ul', {}, items.map((x) => el('li', {}, x))));
    const ready = !s.wrong.length && !s.open.length;
    return el('div', {}, block('To correct', s.wrong, 'bad'), block('Still missing before it can go live', s.open, 'bad'), ready && el('div', { class: 'box good' }, el('h2', {}, 'Ready'), 'Everything a live page needs is there.'), block('Worth a look', s.hints, ''),
      el('button', { type: 'button', class: 'btn', disabled: !ready, onclick: async () => { await flush(); try { const { file } = await api('POST', `/offer/${offer.id}/page`, {}); said.replaceChildren(el('div', { class: 'box good', style: 'margin-top:12px' }, el('h2', {}, 'Your page is made'), el('p', {}, 'The file is here: ', el('code', {}, file)), el('p', {}, `Upload it to your website, in a folder named ${offer.id}. Then open the page on your phone and take the check once.`))); } catch (e) { said.replaceChildren(el('div', { class: 'box bad', style: 'margin-top:12px' }, e.message)); } } }, 'Make the page'), said); }
};

function draw() {
  if (!offer) { $('#head').replaceChildren(el('h1', {}, 'Make your first check')); $('#tabs').replaceChildren(); $('#pane').replaceChildren(el('p', {}, 'Press "New check" on the left.')); return; }
  $('#head').replaceChildren(el('h1', {}, offer.offer || offer.title), el('div', { class: 'tools' }, el('span', { class: 'saved', role: 'status' }, 'Saved'), el('button', { type: 'button', class: 'btn quiet small', onclick: () => create(offer) }, 'Copy'), el('button', { type: 'button', class: 'btn quiet small', onclick: async () => { if (await question(`Take "${offer.offer}" off the list?`, null, 'Take it off')) { await flush(); await api('DELETE', `/offer/${offer.id}`); offers = offers.filter((o) => o.id !== offer.id); offer = offers[0]; draw(); list(); look(); } } }, 'Remove')));
  tabs(); $('#pane').replaceChildren(panes[tab]());
}
function question(title, label, yes = 'Continue') {
  const d = $('#ask'), form = d.querySelector('form'), input = el('input', { type: 'text', autocomplete: 'off' });
  form.replaceChildren(el('h2', {}, title), label ? el('label', {}, label, input) : el('p', {}, 'It is not deleted. The file moves to the folder data/removed.'), el('div', { class: 'row' }, el('button', { class: 'btn', value: 'yes' }, yes), el('button', { class: 'btn quiet', value: 'no', formnovalidate: true }, 'Cancel')));
  d.returnValue = ''; d.showModal(); if (label) input.focus();
  return new Promise((done) => d.addEventListener('close', () => done(d.returnValue === 'yes' ? (label ? input.value.trim() : true) : null), { once: true }));
}
const BLANK = { version: 'products', brand: 'neo', kind: 'score', title: '', lead: '', audience: '', questions: [1, 2, 3].map((n) => ({ id: `q${n}`, topic: '', ask: '', why: '', fix: '', answers: [{ text: 'Yes', points: 3 }, { text: 'Partly', points: 1 }, { text: 'No', points: 0 }] })), bands: [{ from: 0, title: 'There is work to do', text: '' }, { from: 45, title: 'You are part of the way there', text: '' }, { from: 80, title: 'You are in good shape', text: '' }], next: { ending: 'enquiry', title: '', text: '', points: [], button: 'Ask us', link: '', message: '', note: '' }, launch: { word: '', emails: [{ when: 'Right after the check', subject: '', body: '' }, { when: 'Three days later', subject: '', body: '' }] } };
async function create(from) {
  const name = await question(from ? 'Copy this check' : 'New check', 'What do you offer?'); if (!name) return;
  const id = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || `check-${Date.now()}`;
  await flush();
  try { const made = { ...structuredClone(from || BLANK), id, offer: name }; if (from) { delete made.fit; } await api('PUT', `/offer/${id}?new`, made); offers.push(made); await open(id); } catch (e) { say(e.message, true); }
}
$('#new').addEventListener('click', () => create(null));
addEventListener('beforeunload', (e) => { if (timer) e.preventDefault(); });

({ offers, brands } = await api('GET', '/all'));
offer = offers.find((o) => o.id === location.hash.slice(1)) || offers[0]; draw(); list(); look();
