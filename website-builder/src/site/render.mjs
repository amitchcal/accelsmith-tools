// Content data in, finished website out. The HTML is always made here and never edited afterwards.
import { esc } from '../http.mjs';
import { motif, coloursOf } from '../look.mjs';
import { sectionTexts, pageText, wordCount } from '../textchecks.mjs';
import { sha256 } from '../db.mjs';
import { siteCss, fontFiles } from './css.mjs';
import { favicon, namePicture, sharePicture, touchIcon } from './art.mjs';
import { contactPhp } from './php.mjs';
import { legalPages } from './legal.mjs';
import { SITE_JS } from './script.mjs';
import { CHECKS } from '../checks-data.mjs';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const longDate = (iso) => { const d = new Date(new Date(iso).getTime() + 330 * 60000); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
export const isoDay = (iso) => new Date(new Date(iso).getTime() + 330 * 60000).toISOString().slice(0, 10);
const words = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter((w) => w.length > 2).map((w) => w.replace(/s$/, ''));
const mark = (t) => esc(t).replace(/\[\[TO CONFIRM: ([^\]]*)\]\]/g, '<mark class="confirm">[to confirm: $1]</mark>');
export const dial = (n) => { const d = String(n).replace(/\D/g, ''); return !d ? '' : /^\+/.test(n) ? `+${d}` : d.length === 10 ? `+91${d}` : `+${d.replace(/^0+/, '')}`; };
export const keyOf = (label) => String(label).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'field';

/** Opening hours in the form that search engines read. Returns null when the wording is not plain enough. */
export function openingHours(text) {
  const D = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'], day = (w) => D.findIndex((x) => x.startsWith(w.toLowerCase().slice(0, 3)));
  const t = String(text), times = /(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\s*(?:to|-|–|until)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/i.exec(t.replace(/\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*/gi, (m) => m.toLowerCase()));
  if (!times) return null;
  const c = (h, m, ap) => { let x = +h; if (/pm/i.test(ap || '') && x < 12) x += 12; if (/am/i.test(ap || '') && x === 12) x = 0; return `${String(x).padStart(2, '0')}:${m || '00'}`; };
  let days = null;
  const range = /\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\s*(?:to|-|–)\s*(mon|tue|wed|thu|fri|sat|sun)[a-z]*/i.exec(t);
  if (/every day|daily|all days|7 days/i.test(t)) days = [0, 1, 2, 3, 4, 5, 6];
  else if (range) { days = []; for (let i = day(range[1]), n = 0; n < 7; i = (i + 1) % 7, n++) { days.push(i); if (i === day(range[2])) break; } }
  if (!days || (t.match(/\d{1,2}[:.]\d{2}/g) || []).length > 2) return null;
  return [{ '@type': 'OpeningHoursSpecification', dayOfWeek: days.map((i) => D[i][0].toUpperCase() + D[i].slice(1)), opens: c(times[1], times[2], times[3]), closes: c(times[4], times[5], times[6]) }];
}

/**
 * site: { name, content, plan, look, business, facts (Map from usable), packId, schemaType, pictures: Map(file name -> webPicture + about), logo: {name, bytes, width, height}|null,
 *         date (iso), crawlers: {search, training}, sender: 'php'|'buttons', chat: 'none'|'guided', legal: {privacy, terms} or null, consentDate }
 * Returns { files: Map(path -> Buffer | string), pages: [{address, name, title}] }
 */
export async function renderSite(site) {
  const { content, look, business: b } = site, files = new Map(), base = `https://${b.domain || 'example.invalid'}`, colours = coloursOf(look);
  const legal = legalPages(site), pages = [...content.pages.map((p) => ({ ...p })), ...legal];
  const main = pages.filter((p) => !p.legal), has = new Set(pages.map((p) => p.address)), home = pages.find((p) => p.address === '/');
  if (!home) throw new Error('The plan has no home page with the address "/".');
  const rel = (from, to) => { const up = '../'.repeat(from.split('/').filter(Boolean).length); const t = to.replace(/^\//, ''); return (up + t) || './'; };
  const inMenu = main.filter((p) => p.address !== '/').slice(0, 7);
  const year = longDate(site.date);

  /* ----- assets ----- */
  const css = siteCss(look), cssMark = sha256(css).slice(0, 8), jsMark = sha256(SITE_JS).slice(0, 8);
  files.set('site.css', css); files.set('site.js', SITE_JS);
  for (const [n, x] of Object.entries(fontFiles(look.font_pair).files)) files.set(`fonts/${n}`, x);
  files.set('favicon.svg', favicon(look, b.name)); files.set('apple-touch-icon.png', await touchIcon(look, b.name));
  files.set('pictures/share.jpg', await sharePicture(look, b.name, home.headline || home.h1));
  if (site.logo) files.set(`pictures/${site.logo.name}`, site.logo.bytes); else files.set('pictures/name.png', await namePicture(look, b.name));
  const used = new Set(main.flatMap((p) => p.sections.flatMap((s) => s.items.map((i) => i.picture))).filter(Boolean));
  const pictures = new Map([...site.pictures].filter(([n]) => used.has(n)));
  for (const [, p] of pictures) for (const [n, x] of Object.entries(p.files)) files.set(`pictures/${n}`, x);

  /* ----- small parts ----- */
  const action = (p, from, second) => {
    const kind = p.next_action || home.next_action || 'form', hi = encodeURIComponent(`Hello ${b.name}, I am writing from your page “${p.name}”.`);
    const wa = b.whatsapp && { href: `https://wa.me/${dial(b.whatsapp).slice(1)}?text=${hi}`, label: 'Write to us on WhatsApp' }, call = b.phone && { href: `tel:${dial(b.phone)}`, label: `Call ${b.phone}` };
    const mail = b.email && { href: `mailto:${b.email}`, label: `Email ${b.email}` }, form = has.has('/contact/') && { href: rel(from, '/contact/') + (from === '/contact/' ? '#enquiry' : ''), label: site.sender === 'php' ? 'Send an enquiry' : 'See how to reach us' };
    const order = { whatsapp: [wa, call, form, mail], call: [call, wa, form, mail], email: [mail, form, call], meeting: [form, wa, call], form: [form, wa, call, mail] }[kind].filter(Boolean);
    return second ? order[1] : order[0];
  };
  const btn = (a, cls = '') => (a ? `<a class="btn${cls}" href="${esc(a.href)}">${esc(a.label)}</a>` : '');
  const goTo = (from, to) => { const t = String(to || ''); if (/^(https?:|tel:|mailto:)/.test(t)) return /^https?:/.test(t) ? null : t; const a = `/${t.replace(/^\/+|#.*$/g, '').replace(/\/+$/, '')}/`.replace('//', '/'); return has.has(a) ? rel(from, a) + (t.includes('#') ? t.slice(t.indexOf('#')) : '') : null; };
  const button = (s, p) => { if (!s.button) return ''; const to = goTo(p.address, s.button.to), act = action(p, p.address); return to && rel(p.address, p.address) !== to ? btn({ href: to, label: s.button.label }) : btn(act && { ...act, label: s.button.label }); };
  const pic = (name, from, alt, sizes, cls = '') => {
    const p = pictures.get(name); if (!p) return '';
    const set = (t) => p.sizes.map((w) => `${rel(from, `/pictures/${p.base}-${w}.${t}`)} ${Math.min(w, p.width)}w`).join(', '), big = p.sizes.at(-1), w = Math.min(big, p.width);
    return `<picture><source type="image/webp" srcset="${set('webp')}" sizes="${sizes}"><img${cls ? ` class="${cls}"` : ''} src="${rel(from, `/pictures/${p.base}-${big}.jpg`)}" srcset="${set('jpg')}" sizes="${sizes}" width="${w}" height="${Math.round((w * p.height) / p.width)}" alt="${esc(alt || p.about)}" loading="lazy" decoding="async"></picture>`;
  };
  const linkFor = (title, from) => { const t = words(title); const p = main.find((x) => x.address !== from && !['/', '/about/', '/contact/', '/faq/'].includes(x.address) && t.length && words(x.name).length && words(x.name).every((w) => t.includes(w))); return p ? `<p class="to"><a href="${rel(from, p.address)}">${esc(p.name)}: details</a></p>` : ''; };
  const paras = (list, cls = '') => list.map((t) => `<p${cls ? ` class="${cls}"` : ''}>${mark(t)}</p>`).join('');
  const phoneLinks = (t) => mark(t).replace(/\+?\d[\d -]{8,}\d/g, (m) => `<a href="tel:${dial(m)}">${m}</a>`);
  const mapLink = (address, link) => (address ? `<a href="${esc(link || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.name}, ${address}`)}`)}" rel="noopener">Show ${esc(address.split(',')[0])} on the map</a>` : '');

  /* ----- sections ----- */
  function section(s, p, n, band) {
    const from = p.address, hasHead = !!s.heading, H = hasHead ? 'h3' : 'h2', h = (t, c = '') => (t ? `<${H}${hasHead ? '' : ' class="h3"'}${c}>${mark(t)}</${H}>` : '');
    const head = hasHead || (s.text.length && s.items.length) ? `<div class="s-head">${hasHead ? `<h2 id="${s.id}-h">${mark(s.heading)}</h2>` : ''}${s.items.length && s.type !== 'contact' ? paras(s.text) : ''}</div>` : '';
    const txt = s.items.length ? '' : paras(s.text), cols = s.items.length % 3 === 0 && s.items.length > 2 ? ' three' : s.items.length === 1 ? ' one' : s.items.length > 4 ? ' three' : '';
    const wrapS = (inner, extra = '') => `<section class="s s-${s.type} l-${s.layout}${band ? ' band' : ''}${extra}" id="${s.id}"${hasHead ? ` aria-labelledby="${s.id}-h"` : ''}><div class="wrap">${inner}</div></section>`;
    const more = s.button && s.type !== 'call_to_action' ? `<div class="actions">${button(s, p)}</div>` : '';
    const item = (i, o = {}) => { const im = i.picture ? pic(i.picture, from, '', '(min-width:1000px) 380px, 92vw') : ''; return `<li class="it${im ? ' pic' : ''}">${im}${h(i.title)}${i.text ? `<p>${o.phone ? phoneLinks(i.text) : mark(i.text)}</p>` : ''}${i.extra ? `<p class="extra">${o.phone ? phoneLinks(i.extra) : mark(i.extra)}</p>` : ''}${i.price ? `<p class="price">${mark(i.price)}</p>` : ''}${o.after ? o.after(i) : ''}</li>`; };
    const list = (o = {}) => (s.layout === 'c' ? `<ul class="list">${s.items.map((i) => { const l = `${h(i.title)}`, im = i.picture ? pic(i.picture, from, '', '(min-width:760px) 380px, 92vw') : '', r = `${im}${i.text ? `<p>${o.phone ? phoneLinks(i.text) : mark(i.text)}</p>` : ''}${i.extra ? `<p class="extra">${o.phone ? phoneLinks(i.extra) : mark(i.extra)}</p>` : ''}${i.price ? `<p class="price">${mark(i.price)}</p>` : ''}${o.after ? o.after(i) : ''}`; return l && r ? `<li class="two"><div>${l}</div><div>${r}</div></li>` : `<li><div>${l}${r}</div></li>`; }).join('')}</ul>` : `<ul class="grid${s.layout === 'b' ? (s.items.length === 1 ? ' one' : '') : cols}">${s.items.map((i) => item(i, o)).join('')}</ul>`);
    switch (s.type) {
      case 'hero': return ''; // drawn at the top of the page
      case 'price_list': case 'menu': {
        const a = s.items.some((i) => i.text), c = s.items.some((i) => i.extra), menu = s.type === 'menu';
        return wrapS(`${head}<div><table class="prices"><caption class="sr">${mark(s.heading || p.name)}</caption><thead><tr><th scope="col">${menu ? 'Dish' : 'Service'}</th>${a ? `<th scope="col">${menu ? 'What it is' : 'For whom'}</th>` : ''}${c ? `<th scope="col">${menu ? 'Kind' : 'Time'}</th>` : ''}<th scope="col">Price</th></tr></thead><tbody>${s.items.map((i) => `<tr><th scope="row">${mark(i.title)}</th>${a ? `<td>${mark(i.text)}</td>` : ''}${c ? `<td>${mark(i.extra)}</td>` : ''}<td>${mark(i.price || 'Ask us')}</td></tr>`).join('')}</tbody></table>${more}</div>`);
      }
      case 'steps': return wrapS(`${head}<div>${txt}<ol class="steps">${s.items.map((i) => `<li><div>${h(i.title)}${i.text ? `<p>${mark(i.text)}</p>` : ''}${i.extra ? `<p class="extra">${mark(i.extra)}</p>` : ''}</div></li>`).join('')}</ol>${more}</div>`);
      case 'faq': return wrapS(`${head}<div>${txt}<div class="qa">${s.items.map((i) => `<div>${h(i.title)}<p>${mark(i.text)}</p>${i.extra ? `<p>${mark(i.extra)}</p>` : ''}</div>`).join('')}</div>${more}</div>`);
      case 'people': return wrapS(`${head}<ul class="grid three">${s.items.map((i) => `<li class="person">${i.picture && pictures.has(i.picture) ? pic(i.picture, from, `${i.title}${i.extra ? `, ${i.extra}` : ''}`, '(min-width:1000px) 380px, 92vw', 'face') : `<div class="name-panel" aria-hidden="true">${esc(i.title)}</div>`}${h(i.title)}${i.extra ? `<p class="role">${mark(i.extra)}</p>` : ''}${i.text ? `<p>${mark(i.text)}</p>` : ''}</li>`).join('')}</ul>${more}`);
      case 'gallery': { const it = s.items.filter((i) => pictures.has(i.picture)); return it.length ? wrapS(`${head}<ul class="grid${it.length > 2 ? ' three' : ''}">${it.map((i) => `<li class="pic">${pic(i.picture, from, i.title || i.text, '(min-width:1000px) 380px, 92vw')}${i.title || i.text ? `<p class="cap">${mark([i.title, i.text].filter(Boolean).join('. '))}</p>` : ''}</li>`).join('')}</ul>`) : ''; }
      case 'branches': return wrapS(`${head}<div>${list({ phone: true, after: (i) => { const a = i.text.replace(/\[\[[^\]]*\]\]/g, '').trim(); return a ? `<p>${mapLink(a, b.map && a === b.address ? b.map : '')}</p>` : ''; } })}${more}</div>`);
      case 'contact': return wrapS(contactPart(s, p, head));
      case 'call_to_action': return `<section class="s cta" id="${s.id}"><div class="wrap"><div>${s.heading ? `<h2>${mark(s.heading)}</h2>` : ''}${paras(s.text)}</div>${button({ button: s.button || { label: action(p, from)?.label, to: '/contact/' } }, p)}</div></section>`;
      case 'legal': return `<section class="s legal"><div class="wrap">${s.html}</div></section>`;
      default: return s.items.length ? wrapS(`${head}<div>${list({ after: s.type === 'services' ? (i) => linkFor(i.title, from) : null })}${more}</div>`) : wrapS(`${head}<div class="text-only">${txt}${more}</div>`);
    }
  }
  const row = (t, v) => (v ? `<div><dt>${t}</dt><dd>${v}</dd></div>` : '');
  const ways = () => `<dl class="ways">${row('Phone', b.phone && `<a href="tel:${dial(b.phone)}">${esc(b.phone)}</a>`)}${row('WhatsApp', b.whatsapp && `<a href="https://wa.me/${dial(b.whatsapp).slice(1)}?text=${encodeURIComponent(`Hello ${b.name}, I am writing from your contact page.`)}">${esc(b.whatsapp)}</a>`)}${row('Email', b.email && `<a href="mailto:${esc(b.email)}">${esc(b.email)}</a>`)}${row('Address', b.address && `${esc(b.address)}<br>${mapLink(b.address, b.map)}`)}${row('Hours', b.hours && esc(b.hours))}</dl>`;
  const fields = content.form.fields.map((f) => ({ ...f, key: keyOf(f.label) }));
  const serviceNames = [...new Set(main.flatMap((p) => p.sections.filter((s) => s.type === 'services').flatMap((s) => s.items.map((i) => i.title))))].filter(Boolean);
  function form(p) {
    const f = (x) => { const id = `f-${x.key}`, at = `id="${id}" name="${x.key}"${x.required ? ' required' : ''} aria-describedby="${id}-e"`, auto = { name: 'name', email: 'email', phone: 'tel', company: 'organization', city: 'address-level2' }[x.key]; const opts = x.options?.length ? x.options : serviceNames;
      return `<div class="f"><label for="${id}">${esc(x.label)}${x.required ? '' : ' (if you like)'}</label>${x.type === 'textarea' ? `<textarea ${at} maxlength="5000" rows="5"></textarea>` : x.type === 'select' && opts.length ? `<select ${at}><option value="">Please choose</option>${opts.map((o) => `<option>${esc(o)}</option>`).join('')}</select>` : `<input type="${x.type === 'select' ? 'text' : x.type}" ${at} maxlength="200"${auto ? ` autocomplete="${auto}"` : ''}>`}<p class="bad" id="${id}-e" hidden></p></div>`; };
    return `<form class="enquiry" id="enquiry" method="post" action="${rel(p.address, '/contact.php')}" novalidate data-ok="${esc(content.form.success)}" data-fault="${esc(content.form.error)}">${fields.map(f).join('')}<div class="trap" aria-hidden="true"><label for="f-company-website">Leave this empty</label><input type="text" id="f-company-website" name="company_website" tabindex="-1" autocomplete="off"></div><div class="f agree"><input type="checkbox" id="f-agree" name="agree" value="yes" required aria-describedby="f-agree-e"><div><label for="f-agree">${esc(content.form.consent || `I agree that ${b.name} uses these details to answer me.`)}</label> <a href="${rel(p.address, '/privacy/')}">Read the privacy page</a><p class="bad" id="f-agree-e" hidden></p></div></div><button class="btn" type="submit">Send the enquiry</button><div class="said" role="status"></div></form>`;
  }
  function contactPart(s, p, head) {
    const extra = s.items.length ? `<ul class="grid one">${s.items.map((i) => `<li class="it"><h3>${mark(i.title)}</h3>${i.text ? `<p>${phoneLinks(i.text)}</p>` : ''}${i.extra ? `<p class="extra">${phoneLinks(i.extra)}</p>` : ''}</li>`).join('')}</ul>` : '';
    const say = s.text.filter((t) => !(b.phone && t.includes(b.phone) && t.length < 400)); // the details stand in the list beside it
    if (p.address !== '/contact/') return `${head}<div>${paras(say)}${ways()}${extra}</div>`;
    return `<div class="contact"><div>${head}${paras(say)}${ways()}${extra}</div>${site.sender === 'php' ? `<div><h2 class="sr">Enquiry form</h2>${form(p)}</div>` : `<div class="it"><h2>Write or call</h2><p>The quickest way is the one that suits you.</p><div class="actions">${btn(action({ ...p, next_action: 'whatsapp' }, '/contact/'))}${btn(b.phone && { href: `tel:${dial(b.phone)}`, label: `Call ${b.phone}` }, ' second')}${btn(b.email && { href: `mailto:${b.email}`, label: 'Write an email' }, ' second')}</div></div>`}</div>`;
  }
  const chat = (p) => { const qa = main.flatMap((x) => x.sections.filter((s) => s.type === 'faq').flatMap((s) => s.items)).filter((i) => i.title && i.text && !/\[\[/.test(i.text)).slice(0, 12); return site.chat === 'guided' && p.address === '/contact/' && qa.length ? `<section class="s" id="helper"><div class="wrap"><div class="s-head"><h2>Pick a question</h2></div><div class="chat" data-chat>${qa.map((i) => `<details><summary>${esc(i.title)}</summary><p>${esc(i.text)}</p></details>`).join('')}</div></div></section>` : ''; };

  /* ----- structured data ----- */
  const bizId = `${base}/#business`, hours = openingHours(b.hours), biz = { '@context': 'https://schema.org', '@type': site.schemaType || 'LocalBusiness', '@id': bizId, name: b.name, url: `${base}/`, ...(b.phone && { telephone: dial(b.phone) }), ...(b.email && { email: b.email }), ...(b.address && { address: { '@type': 'PostalAddress', streetAddress: b.city && b.address.endsWith(`, ${b.city}`) ? b.address.slice(0, -b.city.length - 2) : b.address, ...(b.city && { addressLocality: b.city }), ...(/^\+91/.test(dial(b.phone || '')) && { addressCountry: 'IN' }) } }), ...(hours && { openingHoursSpecification: hours }), logo: `${base}/pictures/${site.logo ? site.logo.name : 'name.png'}`, image: `${base}/pictures/share.jpg`, description: home.description, ...(b.social?.length && { sameAs: b.social }) };
  function data(p) {
    const url = `${base}${p.address}`, out = [];
    if (p.address === '/') out.push(biz, { '@context': 'https://schema.org', '@type': 'WebSite', name: b.name, url: `${base}/`, publisher: { '@id': bizId } });
    else if (['/about/', '/contact/'].includes(p.address)) out.push(biz);
    if (!p.legal) out.push({ '@context': 'https://schema.org', '@type': 'WebPage', name: p.title, url, dateModified: isoDay(site.date), about: { '@id': bizId } });
    if (p.address !== '/') out.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: `${base}/` }, { '@type': 'ListItem', position: 2, name: p.name, item: url }] });
    const conf = (s) => s.state === 'confirmed' && s.source.every((i) => { const f = site.facts.get(i.split('.')[0]); return !f || f.status !== 'drafted'; });
    for (const s of p.sections || []) {
      if (s.type === 'services' && conf(s) && p.address !== '/') for (const i of s.items) if (i.title && i.text && !/\[\[/.test(i.text)) out.push({ '@context': 'https://schema.org', '@type': 'Service', name: i.title, description: i.text, provider: { '@type': site.schemaType || 'LocalBusiness', '@id': bizId, name: b.name, ...(biz.address && { address: biz.address }), ...(biz.telephone && { telephone: biz.telephone }), ...(hours && { openingHoursSpecification: hours }) }, ...(b.city && { areaServed: b.city }) });
      if (s.type === 'people' && conf(s)) for (const i of s.items) out.push({ '@context': 'https://schema.org', '@type': 'Person', name: i.title, ...(i.extra && { jobTitle: i.extra }), worksFor: { '@id': bizId } });
      if (s.type === 'branches' && conf(s) && s.items.length > 1) for (const i of s.items) if (i.text && !/\[\[/.test(i.text)) { const ph = /\+?\d[\d -]{8,}\d/.exec(i.extra)?.[0], oh = openingHours(i.extra.replace(/\+?\d[\d -]{8,}\d/, '')); out.push({ '@context': 'https://schema.org', '@type': site.schemaType || 'LocalBusiness', name: `${b.name}, ${i.title}`, address: { '@type': 'PostalAddress', streetAddress: i.text }, ...(ph && { telephone: dial(ph) }), ...(oh && { openingHoursSpecification: oh }), parentOrganization: { '@id': bizId }, url }); }
    }
    const qa = (p.sections || []).filter((s) => s.type === 'faq').flatMap((s) => s.items).filter((i) => /\?$/.test(i.title) && i.text);
    if (qa.length) out.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qa.map((i) => ({ '@type': 'Question', name: i.title, acceptedAnswer: { '@type': 'Answer', text: i.text } })) });
    return out.map((o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('\n');
  }

  /* ----- whole pages ----- */
  const art = (kind, w, h, at) => { const first = main.flatMap((p) => p.sections.filter((s) => s.type === 'hero')).flatMap((s) => s.items.map((i) => i.picture)).find((n) => pictures.has(n)); return kind === 'home' && first ? pic(first, '/', '', '(min-width:900px) 44vw, 92vw').replace('loading="lazy"', 'fetchpriority="high"') : motif(look.motif, colours, w, h, at); };
  function topOf(p) {
    const hero = (p.sections || []).find((s) => s.type === 'hero'), a1 = action(p, p.address), a2 = action(p, p.address, true), first = hero?.text?.[0] || '';
    const own = hero?.button ? button(hero, p) : '';
    if (p.address !== '/') return `<div class="pagehead"><div class="wrap"><p class="crumbs"><a href="${rel(p.address, '/')}">Home</a> / ${esc(p.name)}</p><h1>${mark(p.h1)}</h1>${hero ? hero.text.map((t) => `<p class="lead">${mark(t)}</p>`).join('') : ''}${!p.legal && p.address !== '/contact/' && hero ? `<div class="actions">${btn(a1)}</div>` : ''}</div></div>`;
    const line = p.headline && p.headline !== p.h1 ? `<p class="display">${mark(p.headline)}</p><h1 class="sub">${mark(p.h1)}</h1>` : `<h1 class="display">${mark(p.h1)}</h1>`;
    const w1 = `<div>${line}</div>`, w2 = `<div>${hero ? hero.text.map((t) => `<p class="lead">${mark(t)}</p>`).join('') : first}<div class="actions">${own || btn(a1)}${btn(a2, ' second')}</div></div>`;
    const L = look.hero;
    if (L === 'b') return `<div class="hero hero-b"><div class="wrap"><div class="words">${w1}${w2}</div><div class="art">${art('home', 1260, 480)}</div></div></div>`;
    if (L === 'c') return `<div class="hero hero-c"><div class="wrap"><div class="words">${w1}${w2}</div><dl class="keys">${row('Where', b.address && esc(b.address))}${row('Open', b.hours && esc(b.hours))}${row('Phone', b.phone && `<a href="tel:${dial(b.phone)}">${esc(b.phone)}</a>`)}</dl></div></div>`;
    if (L === 'd') return `<div class="hero hero-d"><div class="art">${art('home', 1400, 760, 0.83)}</div><div class="wrap"><div class="frame words">${w1}${w2}</div></div></div>`;
    return `<div class="hero hero-a"><div class="wrap"><div class="words">${w1}${w2}</div><div class="art">${art('home', 640, 800)}</div></div></div>`;
  }
  function body(p) {
    if (p.legal) return section(p.sections[0], p, 0, false);
    const list = (p.sections || []).filter((s) => s.type !== 'hero' && sectionTexts(s).length); let k = 0;
    return list.map((s, n) => section(s, p, n, s.type !== 'call_to_action' && k++ % 2 === (p.address === '/' ? 0 : 1) && list.length > 2)).join('\n') + chat(p);
  }
  function page(p, o = {}) {
    const from = p.address, url = `${base}${p.address}`, asset = (x) => (o.root ? `/${x}` : rel(from, `/${x}`)), act = action(p, from), go = (a) => (o.root ? a : rel(from, a));
    const foot = pages.filter((x) => !x.legal), brand = site.logo ? `<img src="${asset(`pictures/${site.logo.name}`)}" alt="${esc(b.name)}" width="${site.logo.width}" height="${site.logo.height}">` : esc(b.name);
    return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
${o.missing ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.description)}">
<meta property="og:image" content="${base}/pictures/share.jpg">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:url" content="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(b.name)}">
<meta name="twitter:card" content="summary_large_image">`}
<meta name="theme-color" content="${colours.main}">
<link rel="icon" href="${asset('favicon.svg')}" type="image/svg+xml">
<link rel="apple-touch-icon" href="${asset('apple-touch-icon.png')}">
<link rel="stylesheet" href="${asset('site.css')}?v=${cssMark}">
<script src="${asset('site.js')}?v=${jsMark}" defer></script>
${o.missing ? '' : data(p)}
</head>
<body>
<a class="skip" href="#main">Go to the text</a>
<header class="top"><div class="wrap"><a class="brand" href="${go('/')}"${from === '/' && !o.missing ? ' aria-current="page"' : ''}>${brand}</a><button class="btn second menu-button" type="button" aria-expanded="false" aria-controls="menu">Menu</button><nav id="menu" aria-label="Main menu"><ul class="menu">${inMenu.map((x) => `<li><a href="${go(x.address)}"${x.address === from && !o.missing ? ' aria-current="page"' : ''}>${esc(x.name)}</a></li>`).join('')}</ul></nav>${act ? `<a class="btn act" href="${esc(o.root ? act.href.replace(/^(\.\.\/|\.\/)*/, (m) => (/^(https?|tel|mailto):/.test(act.href) ? m : '/')) : act.href)}">${esc(act.label.replace(/^Call .*/, 'Call us').replace(/^Email .*/, 'Write an email').replace('Write to us on WhatsApp', 'WhatsApp'))}</a>` : ''}</div></header>
<main id="main">
${o.inner || `${topOf(p)}\n${body(p)}`}
</main>
<footer class="foot"><div class="wrap"><div class="cols"><div><p class="big">${esc(b.name)}</p>${b.address ? `<p>${esc(b.address)}</p>` : ''}${b.phone ? `<p><a href="tel:${dial(b.phone)}">${esc(b.phone)}</a></p>` : ''}${b.email ? `<p><a href="mailto:${esc(b.email)}">${esc(b.email)}</a></p>` : ''}</div>
<div><ul>${foot.map((x) => `<li><a href="${go(x.address)}">${esc(x.name)}</a></li>`).join('')}</ul></div>
<div>${b.hours ? `<p>${esc(b.hours)}</p>` : ''}<ul>${legal.map((x) => `<li><a href="${go(x.address)}">${esc(x.name)}</a></li>`).join('')}${(b.social || []).map((u) => `<li><a href="${esc(u)}" rel="noopener">${esc(profileName(u))}</a></li>`).join('')}</ul></div></div>
<p class="end">Last updated <time datetime="${isoDay(site.date)}">${year}</time></p></div></footer>
${act && !o.missing && !p.legal ? `<div class="stay"><a class="btn" href="${esc(act.href)}">${esc(act.label)}</a></div>` : ''}
</body>
</html>
`;
  }
  for (const p of pages) files.set(`${p.address.slice(1)}index.html`, page(p));
  files.set('404.html', page({ address: '/404/', name: 'Not found', title: `Page not found | ${b.name}`, description: '', next_action: home.next_action }, { root: true, missing: true, inner: `<div class="pagehead"><div class="wrap"><h1>This page is not here</h1><p class="lead">The address may have changed. These pages will help you further.</p><ul>${main.map((x) => `<li><a href="${x.address}">${esc(x.name)}</a></li>`).join('')}</ul></div></div>` }));

  /* ----- files for machines ----- */
  const day = isoDay(site.date), bots = CHECKS.ai_crawlers, blocked = bots.filter((x) => (['search', 'user'].includes(x.purpose) && site.crawlers?.search === 'block') || (['training', 'control'].includes(x.purpose) && site.crawlers?.training === 'block'));
  files.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `<url><loc>${base}${p.address}</loc><lastmod>${day}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  files.set('robots.txt', `${blocked.length ? `${blocked.map((x) => `User-agent: ${x.name}`).join('\n')}\nDisallow: /\n\n` : ''}User-agent: *\nAllow: /\n\nSitemap: ${base}/sitemap.xml\n`);
  files.set('llms.txt', `# ${b.name}\n\n> ${home.description}\n\n## Pages\n${main.map((p) => `- [${p.name}](${base}${p.address}): ${p.description}`).join('\n')}\n`);
  files.set('.htaccess', htaccess(b.domain, site.redirects || []));
  if (site.sender === 'php') files.set('contact.php', contactPhp({ fields, content, business: b }));
  return { files, pages: pages.map((p) => ({ address: p.address, name: p.name, title: p.title, legal: !!p.legal, words: p.legal ? 0 : wordCount(pageText(p)) })) };
}
const profileName = (u) => { const h = u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]; return { 'instagram.com': 'Instagram', 'facebook.com': 'Facebook', 'linkedin.com': 'LinkedIn', 'youtube.com': 'YouTube', 'x.com': 'X', 'g.page': 'Google listing', 'maps.app.goo.gl': 'Google listing', 'google.com': 'Google listing' }[h] || h; };

const htaccess = (domain, redirects) => `# Made by the website builder
Options -Indexes
DirectoryIndex index.html
ErrorDocument 404 /404.html
AddDefaultCharset utf-8
AddType font/woff2 .woff2
AddType image/webp .webp
AddType text/plain .txt

<IfModule mod_rewrite.c>
RewriteEngine On
# one address for each page: https, without www, without index.html
RewriteCond %{REQUEST_URI} !^/\\.well-known/
RewriteCond %{HTTPS} !=on
RewriteCond %{HTTP:X-Forwarded-Proto} !=https
RewriteRule ^(.*)$ https://${domain || '%{HTTP_HOST}'}/$1 [R=301,L]
RewriteCond %{HTTP_HOST} ^www\\. [NC]
RewriteRule ^(.*)$ https://${domain || '%{HTTP_HOST}'}/$1 [R=301,L]
RewriteCond %{THE_REQUEST} \\s/+(.*/)?index\\.html[\\s?] [NC]
RewriteRule ^(.*/)?index\\.html$ /$1 [R=301,L]
${redirects.map(([a, b]) => `RewriteRule ^${a.replace(/^\/|\/$/g, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?$ ${b} [R=301,L]`).join('\n')}
</IfModule>

<IfModule mod_headers.c>
Header always set X-Content-Type-Options "nosniff"
Header always set Referrer-Policy "strict-origin-when-cross-origin"
Header always set Content-Security-Policy "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; font-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'"
<FilesMatch "\\.(css|js|woff2|webp|jpg|png|svg)$">
Header set Cache-Control "public, max-age=2592000"
</FilesMatch>
<FilesMatch "\\.(html|txt|xml)$">
Header set Cache-Control "no-cache"
</FilesMatch>
</IfModule>

<IfModule mod_deflate.c>
AddOutputFilterByType DEFLATE text/html text/css text/javascript application/javascript image/svg+xml application/xml text/plain
</IfModule>
# Strict-Transport-Security is left out on purpose. Add it after https has worked for a week.
`;
