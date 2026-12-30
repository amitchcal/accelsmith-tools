// Checks on every text before it may become a page. Prefer a false alarm to a miss (WB-0403, WB-0404).
const UNITS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const BIG = { hundred: 100, thousand: 1e3, lakh: 1e5, lakhs: 1e5, million: 1e6, crore: 1e7, crores: 1e7 };
const MARK = /\[\[TO CONFIRM:[^\]]*\]\]/g;
export const markers = (t) => String(t).match(MARK) || [];
const words = (t) => (String(t).match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []);
export const wordCount = (t) => words(t).length;

/** Every number, price, time, phone, email and address in a text, brought to one form. Returns [[token, as written]]. */
export function figures(text) {
  let t = String(text).replace(MARK, ' ').replace(/[\u00a0\u2009\u202f]/g, ' ');
  const out = [], take = (re, fn) => { t = t.replace(re, (...m) => { const v = fn(...m); if (v == null) return m[0]; for (const x of [].concat(v)) out.push([x, m[0].trim()]); return ' ~ '; }); };
  take(/https?:\/\/[^\s)]+/gi, (m) => `w:${m.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[/.]+$/, '')}`);
  take(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, (m) => `m:${m.toLowerCase()}`);
  take(/\b(?:[a-z0-9-]+\.)+(?:com|in|org|net|co|example|shop|online|biz|info)\b(?:\/[^\s)]*)?/gi, (m) => `w:${m.toLowerCase().replace(/^www\./, '').replace(/\/$/, '')}`);
  take(/\+?\d[\d -]{8,}\d/g, (m) => { const d = m.replace(/\D/g, ''); return d.length >= 10 ? `p:${d.slice(-10)}` : null; });
  take(/\b(\d{1,2})[:.](\d{2})\s*(am|pm|a\.m\.|p\.m\.)?(?![\d%])/gi, (m, h, mi, ap) => (+h < 25 && +mi < 60 ? time(h, mi, ap) : null));
  take(/\b(\d{1,2})\s*(am|pm|a\.m\.|p\.m\.)(?!\w)/gi, (m, h, ap) => time(h, 0, ap));
  take(/(\d[\d,]*(?:\.\d+)?)\s*(hundred|thousand|lakhs?|million|crores?)\b/gi, (m, n, b) => `n:${num(n) * BIG[b.toLowerCase()]}`);
  take(/\d+(?:,\d+)*(?:\.\d+)?/g, (m) => `n:${num(m)}`);
  const w = '(?:' + Object.keys(UNITS).join('|') + ')';
  take(new RegExp(`\\b(${w})(?:[- ](two|three|four|five|six|seven|eight|nine))?(?:\\s+(hundred|thousand|lakhs?|million|crores?))?\\b`, 'gi'), (m, a, b, c) => { let n = UNITS[a.toLowerCase()]; if (b && n >= 20) n += UNITS[b.toLowerCase()]; else if (b) return [`n:${n}`, `n:${UNITS[b.toLowerCase()]}`]; return `n:${n * (c ? BIG[c.toLowerCase()] : 1)}`; });
  take(/\b(?:an?|one)\s+(hundred|thousand|lakh|million|crore)\b/gi, (m, b) => `n:${BIG[b.toLowerCase()]}`);
  take(/\b(hundreds|thousands|lakhs|millions|crores|dozens?)\b/gi, (m) => `n:${m.toLowerCase()}`);
  take(/\bone (year|month|week|day|hour|minute|visit|branch|outlet)s?\b/gi, () => 'n:1');
  return out;
}
const num = (s) => Number(String(s).replace(/,/g, ''));
const time = (h, m, ap) => { let x = +h; if (ap && /p/i.test(ap) && x < 12) x += 12; if (ap && /a/i.test(ap) && x === 12) x = 0; return `t:${x * 60 + +m}`; };

const CAPS_OK = new Set('i we our you your my monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december whatsapp google email phone faq ok yes no english india indian india’s mr mrs ms dr sms pdf rs inr gst'.split(' '));
/** Names written with capital letters inside a sentence. */
export function names(text) {
  const out = [];
  for (const s of String(text).replace(MARK, ' ').split(/(?<=[.!?:])\s+|\n+|(?<=[“"(])/)) {
    for (const m of s.matchAll(/\p{Lu}[\p{L}\p{M}'’]*(?:[ -](?:(?:of|and|the|de|for) )?\p{Lu}[\p{L}\p{M}'’]*)*/gu)) {
      let parts = m[0].split(/[ -]/);
      if (!s.slice(0, m.index).match(/[\p{L}\p{N}]/u)) parts = parts.slice(1); // the first word of a sentence always has a capital
      const left = parts.map((p) => p.replace(/['’]s$/, '')).filter((p) => /^\p{Lu}/u.test(p) && p.length > 1 && !CAPS_OK.has(p.toLowerCase()));
      if (left.length) out.push(left.join(' '));
    }
  }
  return out;
}
export const wholeWord = (w) => new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’]/g, "['’]").replace(/[\s-]+/g, '[\\s-]+')}(?![\\p{L}\\p{N}])`, 'iu');
const CLAIMS = ['award', 'awards', 'awarded', 'certified', 'licensed', 'approved', 'partner', 'partners', 'guaranteed', 'guarantee', 'first', 'only', 'largest', 'oldest', 'years', 'best', 'leading', 'trusted'];

export const sectionTexts = (s) => [s.heading, ...s.text, ...s.items.flatMap((i) => [i.title, i.text, i.extra, i.price]), s.button?.label].filter(Boolean);
export const pageText = (p) => [p.headline, p.h1, ...p.sections.flatMap(sectionTexts)].filter(Boolean).join('\n');
const grams = (t) => { const w = words(t.toLowerCase()), s = new Set(); for (let i = 0; i + 5 <= w.length; i++) s.add(w.slice(i, i + 5).join(' ')); return s; };
export function alike(a, b) { const x = grams(a), y = grams(b); if (!x.size || !y.size) return 0; let n = 0; for (const g of x) if (y.has(g)) n++; return n / (x.size + y.size - n); }

/**
 * facts: Map from usable(). ctx: { banned, notSay, business, accepted:Set of keys, files }
 * Returns [{ level: 'error' | 'ask' | 'hint', page, section, words, message, key }]
 */
export function checkContent(content, facts, ctx = {}) {
  const out = [], add = (level, page, section, w, message) => { const key = `${page}|${section}|${w}|${message.slice(0, 40)}`; if (level === 'ask' && ctx.accepted?.has(key)) return; if (!out.some((x) => x.key === key)) out.push({ level, page, section, words: w, message, key }); };
  const b = ctx.business || {}, always = [b.name, b.legal_name, b.phone, b.whatsapp, b.email, b.address, b.city, b.hours, b.domain, ...(b.social || [])].filter(Boolean).join('\n');
  const textFor = (idsList) => idsList.map((id) => facts.get(id.split('.')[0])?.text || '').join('\n');
  const all = [...facts.values()].map((f) => f.text).join('\n'), known = new Set(words(`${all}\n${always}\n${(ctx.files || []).map((f) => `${f.data.shows} ${f.data.who}`).join('\n')}`.toLowerCase()).flatMap((w) => [w, w.replace(/['’]s$/, ''), ...w.split('-')]));
  const alwaysFig = new Set(figures(always).map((x) => x[0]));

  function look(page, section, texts, source) {
    const src = `${textFor(source)}\n${always}`, have = new Set(figures(src).map((x) => x[0]));
    for (const t of texts) {
      if (/<\/?[a-z][^>]*>/i.test(t)) add('error', page, section, t.slice(0, 60), 'There is HTML code in this text. Only plain text is allowed.');
      for (const [tok, w] of figures(t)) if (!have.has(tok) && !alwaysFig.has(tok)) add('error', page, section, w, `“${w}” is not in the answers named as the source (${source.join(', ') || 'none'}).`);
      for (const n of names(t)) if (!n.split(' ').every((x) => known.has(x.toLowerCase()))) add('error', page, section, n, `The name “${n}” is not in the facts. If it is true, add it as a fact first. If it is an ordinary word, write it with a small letter.`);
      for (const w of ctx.banned || []) if (wholeWord(w).test(t)) add('error', page, section, w, `“${w}” is on the list of words not to use.`);
      for (const w of ctx.notSay || []) if (w && wholeWord(w).test(t)) add('error', page, section, w, `The client does not want “${w}” on the site.`);
      for (const w of CLAIMS) if (wholeWord(w).test(t) && !wholeWord(w).test(src)) add('ask', page, section, w, `“${w}” is a claim, and the named source does not use this word: “${around(t, w)}”`);
    }
  }
  const titles = new Map(), descs = new Map(), phrases = new Map();
  for (const p of content.pages) {
    const legal = p.sections.some((s) => s.type === 'legal'), src = [...new Set(p.sections.flatMap((s) => s.source))];
    look(p.address, 'top of the page', [p.title, p.description, p.headline, p.h1].filter(Boolean), src);
    for (const s of p.sections) {
      if (s.type === 'legal') { look(p.address, s.id, [], s.source); continue; }
      if (!s.source.length) add('error', p.address, s.id, s.heading || s.id, 'This section names no question as its source.');
      for (const id of s.source) if (!facts.has(id.split('.')[0])) add('error', p.address, s.id, id, `${id} has no usable answer in this project.`);
      look(p.address, s.id, sectionTexts(s), s.source);
      if (!sectionTexts(s).length) add('error', p.address, s.id, s.id, 'This section is empty.');
      if (['price_list', 'menu'].includes(s.type) && s.items.some((i) => /\d/.test(i.price)) && !sectionTexts(s).some((t) => /\b(19|20)\d\d\b/.test(t) || markers(t).length)) add('error', p.address, s.id, 'price date', 'Prices need the date on which the client set them.');
      if (s.button && /^(read|learn|know|find out|see|view)? ?more$|^click( here)?$|^here$/i.test(s.button.label)) add('error', p.address, s.id, s.button.label, 'The button must say where it leads.');
    }
    const dup = (m, v, what) => { if (!v) return; const k = v.toLowerCase(); if (m.has(k)) add('error', p.address, 'top of the page', v, `The same ${what} is used on ${m.get(k)}.`); else m.set(k, p.address); };
    if (!p.h1) add('error', p.address, 'top of the page', 'h1', 'The main heading is missing.');
    if (p.title.length < 30 || p.title.length > 60) add('error', p.address, 'top of the page', p.title || 'title', `The title has ${p.title.length} characters. It needs 30 to 60.`);
    if (p.description.length < 70 || p.description.length > 160) add('error', p.address, 'top of the page', p.description.slice(0, 60) || 'description', `The description has ${p.description.length} characters. It needs 70 to 160.`);
    dup(titles, p.title, 'title'); dup(descs, p.description, 'description'); dup(phrases, p.phrase, 'search phrase');
    if (p.phrase && !legal) { const flat = (t) => t.toLowerCase().replace(/-/g, ''), inIt = (t) => words(flat(p.phrase)).filter((w) => w.length > 2).every((w) => flat(t).includes(w.replace(/s$/, ''))); if (!inIt(p.title) || !inIt(p.h1)) add('hint', p.address, 'top of the page', p.phrase, `The search phrase “${p.phrase}” is not in both the title and the main heading.`); }
    if (wordCount(pageText(p)) > 800 && !p.sections.some((s) => /at a glance|summary/i.test(s.heading))) add('hint', p.address, 'page', p.name, 'This page has over 800 words. A section “At a glance” near the top would help.');
  }
  for (let i = 0; i < content.pages.length; i++) for (let j = i + 1; j < content.pages.length; j++) { const n = alike(pageText(content.pages[i]), pageText(content.pages[j])); if (n >= 0.6) add('error', content.pages[j].address, 'page', content.pages[j].name, `Nearly the same text as ${content.pages[i].address} (${Math.round(n * 100)}%).`); }
  if (content.auto_reply?.body) look('automatic reply', 'email', [content.auto_reply.subject, content.auto_reply.body], ['H1', 'H3', 'H4', 'A1', 'A2', 'C3', 'B3']);
  return out;
}
const around = (t, w) => { const i = t.search(wholeWord(w)); return t.slice(Math.max(0, i - 30), i + w.length + 30).trim(); };

/** Places where a missing fact is needed but no marker stands. Code adds the marker, because a silent gap is worse. */
export function addMarkers(content, set) {
  const added = [], open = set.followups.filter((f) => f.state === 'open' && /^(SAL3|FOD2|GEN2)\.\d+\.(address|phone|hours)$/.test(f.target));
  for (const f of open) {
    const [id, n, field] = f.target.split('.'), fact = set.facts.find((x) => x.id === id), name = fact?.value?.[n - 1]?.name;
    if (!name) continue;
    const what = { address: 'address', phone: 'phone', hours: 'opening hours' }[field], mark = `[[TO CONFIRM: ${what} of ${name} (${id})]]`;
    for (const p of content.pages) for (const s of p.sections) if (['branches', 'contact'].includes(s.type)) for (const it of s.items) if (it.title.toLowerCase().includes(name.toLowerCase())) { const t = [it.text, it.extra, it.price].join(' '); if (!markers(t).some((m) => m.toLowerCase().includes(what.split(' ').pop()) && m.includes(id))) { it.extra = [it.extra, mark].filter(Boolean).join('. '); added.push(`${p.name}: ${mark}`); } }
  }
  return added;
}
export const correctionPrompt = (faults) => `Your last reply has these faults. Correct them and return the complete JSON object again, nothing else. Keep everything that is not named here as it was.\n${faults.map((f, i) => `${i + 1}. ${f.page ? `Page ${f.page}, ${f.section}: ` : ''}${f.message || f}`).join('\n')}`;
