// The frame of every page and the parts that repeat. A score is shown as a surveyor's staff: a ruler with the mark at 90.
import { handAccess, handOutside, isOutside, ownerPart } from '../access.mjs';
import { esc, html, raw, send } from '../http.mjs';
import { setting } from '../db.mjs';
import { longDate, today } from '../dates.mjs';
import { HANDS } from '../checks-data.mjs';

export { longDate, today };
export const STEPS = ['The site', 'Reading the pages', 'Automatic checks', 'Checks that need reading', 'Results', 'Hand over', 'Check again', 'Tests by hand', 'AI assistants', 'Report'];
export const THEMES = { staff: 'Field green', vermilion: 'Vermilion', indigo: 'Indigo' }, ACCENT = { staff: '#0b5d4e', vermilion: '#a3361c', indigo: '#3b3f98' };
export const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; frame-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
const V = Date.now().toString(36);
let flash = null; export const say = (text, list = []) => { flash = { kind: 'good', text, list }; }, complain = (text, list = []) => { flash = { kind: 'bad', text, list }; };
const take = () => { const f = flash; flash = null; return f; };
export const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const shell = (title, body, { bare = false } = {}) => html`<!doctype html><html lang="en-IN" data-theme="${setting('theme')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${title}</title><link rel="stylesheet" href="/public/app.css?v=${V}"><link rel="icon" href="/public/icon.svg" type="image/svg+xml">${bare ? '' : html`<script src="/public/app.js?v=${V}" defer></script>`}</head><body>${body}</body></html>`;
export function page(res, { title, main, a = null, step = 0, open = false, status = 200 }) {
  const f = open ? null : take(), tool = setting('tool_name');
  send(res, status, shell(title === tool ? tool : `${title} | ${tool}`, html`<a class="skip" href="#main">Skip to the content</a><header class="top"><a class="brand" href="/">${mark}<span>${tool}</span></a>${open ? '' : html`<nav aria-label="Main"><a href="/">Sites</a><a href="/new">New check</a><a href="/settings">Settings</a><form method="post" action="/logout"><button class="plain">Lock</button></form></nav>`}</header>${a ? steps(a, step) : ''}<main id="main" tabindex="-1" class="${a ? 'work' : ''}">${f ? note(f.kind, f.text, f.list) : ''}${main}</main>`), { 'Content-Security-Policy': CSP });
}
export const publicPage = (res, title, body, status = 200) => send(res, status, shell(title, body, { bare: true }), { 'Content-Security-Policy': CSP });
const mark = raw('<svg viewBox="0 0 12 30" width="12" height="30" aria-hidden="true"><path d="M1 0h10v30H1z" fill="#fff"/><path d="M1 0h5v5H1zM6 5h5v5H6zM1 10h5v5H1zM6 15h5v5H6zM1 20h5v5H1zM6 25h5v5H6z" fill="var(--accent)"/><path d="M1 0h10v30H1z" fill="none" stroke="currentColor"/></svg>');
const steps = (a, now) => html`<div class="where"><p><strong>${a.data.request.site_name}</strong> <span>${a.data.request.live_domain}, check ${a.n}, ${longDate(a.at)}</span></p><details class="steps" ${raw('data-steps')}><summary>Step ${now} of 10: ${STEPS[now - 1]}</summary><ol>${STEPS.map((s, i) => html`<li class="${[a.data.done[i + 1] && 'done', i + 1 === now && 'here'].filter(Boolean).join(' ')}"><a href="/a/${a.run_id}/s/${i + 1}"${i + 1 === now ? raw(' aria-current="step"') : ''}><b>${i + 1}</b> ${s}${a.data.done[i + 1] ? html`<span class="sr"> (done)</span>` : ''}</a></li>`)}</ol></details></div>`;

export const note = (kind, text, list = []) => html`<div class="note ${kind}" role="${kind === 'bad' ? 'alert' : 'status'}"><p>${text}</p>${list.length ? html`<ul>${list.map((x) => html`<li>${x}</li>`)}</ul>` : ''}</div>`;
export const head = (n, title, lead) => html`<div class="head">${n ? html`<p class="small">Step ${n} of 10</p>` : ''}<h1>${title}</h1><p class="lead">${lead}</p></div>`;
export const block = (title, body, { id = '', count = null } = {}) => html`<section class="block"${id ? raw(` id="${esc(id)}"`) : ''}><h2>${title}${count != null ? html` <span class="count">${count}</span>` : ''}</h2>${body}</section>`;
export const fold = (title, body, open = false, id = '') => html`<details class="fold"${id ? raw(` id="${esc(id)}"`) : ''}${open ? raw(' open') : ''}><summary>${title}</summary><div>${body}</div></details>`;
let uid = 0;
export function field(name, label, { value = '', type = 'text', hint = '', need = false, rows = 0, options = null, more = '' } = {}) {
  const id = `f${++uid % 1e6}`, at = raw(`id="${id}" name="${esc(name)}"${need ? ' required' : ''}${hint ? ` aria-describedby="${id}h"` : ''}${more ? ` ${more}` : ''}`);
  return html`<div class="field"><label for="${id}">${label}</label>${hint ? html`<p class="hint" id="${id}h">${hint}</p>` : ''}${options ? html`<select ${at}>${options.map(([v, t]) => html`<option value="${v}"${String(v) === String(value) ? raw(' selected') : ''}>${t}</option>`)}</select>` : rows ? html`<textarea ${at} rows="${rows}">${value}</textarea>` : html`<input type="${type}" ${at} value="${value}">`}</div>`;
}
export const tick = (name, label, on = false, value = 'yes') => html`<label class="tick"><input type="checkbox" name="${name}" value="${value}"${on ? raw(' checked') : ''}><span>${label}</span></label>`;
export const choice = (name, value, title, text, on = false) => html`<label class="choice"><input type="radio" name="${name}" value="${value}"${on ? raw(' checked') : ''}><span><b>${title}</b>${text ? html`<small>${text}</small>` : ''}</span></label>`;
export const form = (action, body, { files = false, cls = '' } = {}) => html`<form method="post" action="${action}"${files ? raw(' enctype="multipart/form-data"') : ''}${cls ? raw(` class="${cls}"`) : ''}>${body}</form>`;
export const btn = (label, kind = '', attrs = '') => html`<button class="btn ${kind}"${attrs ? raw(` ${attrs}`) : ''}>${label}</button>`;
export const link = (href, label, kind = 'second') => html`<a class="btn ${kind}" href="${href}">${label}</a>`;
export const one = (action, label, fields = {}, kind = 'second') => form(action, html`${Object.entries(fields).map(([k, v]) => html`<input type="hidden" name="${k}" value="${v}">`)}${btn(label, kind)}`, { cls: 'inline' });
let cid = 0;
export const copyBox = (label, text, { rows = 6 } = {}) => { const id = `c${++cid % 1e6}`; return html`<div class="copy"><textarea id="${id}" readonly rows="${rows}" aria-label="${label}">${text}</textarea><button type="button" class="btn second" data-copy="${id}">${label}</button><span class="said" role="status"></span></div>`; };
export const pager = (a, n, ready, why = '') => html`<div class="pager">${n > 1 ? html`<a href="/a/${a.run_id}/s/${n - 1}">Back: ${STEPS[n - 2]}</a>` : html`<span></span>`}${n < 10 ? (ready ? link(`/a/${a.run_id}/s/${n + 1}`, `Next: ${STEPS[n]}`, '') : html`<span class="small">${why}</span>`) : ''}</div>`;

/* ---------- a score on the staff ---------- */
export function staff(name, now, { before = null, coverage = null, sub = '' } = {}) {
  const x = (v) => 4 + v * 2.92, ticks = Array.from({ length: 21 }, (_, i) => `M${x(i * 5)} 26v${i % 2 ? 5 : 9}`).join(''), said = now == null ? 'not judged' : `${now.toFixed(1)} of 100${before != null ? `, before ${before.toFixed(1)}` : ''}`;
  return html`<div class="staff"><p class="name">${name}</p><p class="figure"><b>${now == null ? 'Not judged' : now.toFixed(1)}</b>${coverage != null && coverage < 0.6 && now != null ? html` <span class="tag warn">partial</span>` : ''}${before != null && now != null ? html` <span class="small">before ${before.toFixed(1)}</span>` : ''}</p><svg viewBox="0 0 300 48" role="img" aria-label="${name}: ${said}"><path d="M4 26h292" stroke="var(--ink)" stroke-width="1.5"/><path d="${ticks}" stroke="var(--soft)"/><text x="${x(0)}" y="47" class="t">0</text><text x="${x(50)}" y="47" class="t mid">50</text><text x="${x(90)}" y="47" class="t mid">90</text>${now == null ? '' : raw(`<rect x="4" y="13" width="${(now * 2.92).toFixed(1)}" height="11" fill="var(--accent)"/>`)}${before == null ? '' : raw(`<path d="M${x(before)} 8v18" stroke="var(--ink)" stroke-width="2" stroke-dasharray="3 2"/>`)}<path d="M${x(90)} 4v24" stroke="var(--ink)" stroke-width="2.5"/></svg>${coverage != null ? html`<p class="small">${Math.round(coverage * 100)}% of the checks judged${sub ? html`. ${sub}` : ''}</p>` : sub ? html`<p class="small">${sub}</p>` : ''}</div>`;
}

/* ---------- "By hand" ---------- */
/** The small marks of the test texts: **bold**, *stressed*, `code`, numbered lines. */
export function marks(t) {
  const inline = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>'), out = []; let list = null;
  for (const l of t.split('\n').map((x) => x.trim()).filter(Boolean)) { const m = /^(\d+)\.\s+(.*)/.exec(l); if (m) { if (!list) { list = []; out.push(list); } list.push(inline(m[2])); } else { list = null; out.push(inline(l)); } } return raw(out.map((x) => (Array.isArray(x) ? `<ol>${x.map((y) => `<li>${y}</li>`).join('')}</ol>` : `<p>${x}</p>`)).join(''));
}
export const handOf = (id) => HANDS.find((h) => h.id === id);
/** The card of one test. form = extra fields. done = only "Mark as done" (steps 1 to 7), otherwise pass and fail. */
export function handCard(a, id, { done = true, fill = {}, fields = '', skip = '' } = {}) {
  const h = handOf(id), s = a?.data.hand[id], text = (isOutside(a) ? handOutside(id) : h.body).replaceAll('{address}', fill.address || 'the address of the site').replaceAll('{domain}', fill.domain || 'the domain'); if (skip) return html`<section class="hand off" id="${id}"><h2>${h.title}</h2><p>Left out: ${skip}</p></section>`;
  return html`<section class="hand ${s?.state || ''}" id="${id}"><h2><span class="by">By hand</span> ${h.title} ${s ? html`<span class="tag ${s.state === 'fail' ? 'bad' : s.state === 'skip' ? '' : 'good'}">${{ done: 'Done', pass: 'Passed', fail: 'To correct', skip: 'Left out' }[s.state]}, ${longDate(s.date)}</span>` : ''}</h2>${marks(text)}${isOutside(a) && ownerPart(id) ? html`<p class="small"><strong>Needs the owner:</strong> ${ownerPart(id)} This goes into the report as a point for them.</p>` : html`<p class="small"><strong>Access:</strong> ${handAccess(id)}</p>`}${a ? form(`/a/${a.run_id}/hand/${id}`, html`${fields}<div class="row">${field('date', 'Date', { type: 'date', value: s?.date || today(), need: true })}${field('note', 'Note', { value: s?.note || '' })}${done ? '' : html`<div class="field"><label for="shot-${id}">Screenshot</label><input id="shot-${id}" type="file" name="shot" accept="image/png,image/jpeg,image/webp"></div>`}</div>${s?.shot ? html`<p><a href="/a/${a.run_id}/shot/${s.shot}" target="_blank" rel="noopener">Look at the screenshot</a></p>` : ''}<div class="acts">${done ? btn(s ? 'Save again' : 'Mark as done', 'second', 'name="state" value="done"') : html`${btn('Passed', '', 'name="state" value="pass"')}${btn('To correct', 'second', 'name="state" value="fail"')}${btn('Leave out, for the reason in the note', 'plain', 'name="state" value="skip"')}`}</div>`, { files: !done }) : ''}</section>`;
}
