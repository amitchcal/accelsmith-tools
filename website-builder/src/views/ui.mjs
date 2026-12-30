// The frame of every owner's page and the parts that repeat: buttons, fields, notes, "By hand" cards.
import { html, raw, send, esc } from '../http.mjs';
import { setting } from '../db.mjs';
import { STEPS } from '../work.mjs';
import { handOf, fill } from '../launch.mjs';
import { pack } from '../bank.mjs';
import { longDate } from '../site/render.mjs';

export const THEMES = { ember: 'Ember orange', harbour: 'Harbour blue', plum: 'Plum' };
export const CSP = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'self'; frame-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'";
const V = Date.now().toString(36); // a new number at every start, so that a changed style is never taken from the browser's store

/* one message for the next page: there is one owner, so one place is enough */
let flash = null;
export const say = (text, list = []) => { flash = { kind: 'good', text, list }; };
export const complain = (text, list = []) => { flash = { kind: 'bad', text, list }; };
const takeFlash = () => { const f = flash; flash = null; return f; };

export const day = (iso) => (iso ? longDate(String(iso).length === 10 ? `${iso}T06:00:00Z` : iso) : '');
export const clock = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
export const today = () => new Date(Date.now() + 330 * 60e3).toISOString().slice(0, 10);
export const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export function layout({ title, main, p = null, step = 0, wide = false, open = false }) {
  const f = open ? null : takeFlash(), tool = setting('tool_name');
  return html`<!doctype html><html lang="en-IN" data-theme="${setting('theme')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}${title === tool ? '' : ` | ${tool}`}</title><link rel="stylesheet" href="/public/app.css?v=${V}"><link rel="icon" href="/public/icon.svg" type="image/svg+xml"><script src="/public/app.js?v=${V}" defer></script></head><body>
<a class="skip" href="#main">Skip to the content</a>
<header class="top"><a class="brand" href="/">${tool}</a>${open ? '' : html`<nav aria-label="Main"><a href="/">Clients</a><a href="/settings">Settings</a><form method="post" action="/logout"><button class="plain">Lock</button></form></nav>`}</header>
${p ? projectHead(p, step) : ''}
<div class="${p ? 'cols' : 'one'}${wide ? ' wide' : ''}">${p ? rail(p, step) : ''}<main id="main" tabindex="-1">${f ? note(f.kind, f.text, f.list) : ''}${main}</main></div></body></html>`;
}
export const page = (res, o, status = 200) => send(res, status, layout(o), { 'Content-Security-Policy': CSP });

const projectHead = (p) => html`<div class="ticket"><div><strong>${p.data.client}</strong><span>${pack(p.data.pack)?.name || p.data.pack}</span></div>${p.data.practice ? html`<span class="tag">Practice, not a real client</span>` : ''}</div>`;
const rail = (p, step) => html`<nav class="rail" aria-label="Steps"><ol>${STEPS.map((s, i) => { const n = i + 1, done = p.data.done[n], stale = p.data.stale[n]; return html`<li class="${[done && 'done', stale && 'stale', n === step && 'here'].filter(Boolean).join(' ')}"><a href="/p/${p.id}/s/${n}"${n === step ? raw(' aria-current="step"') : ''}><span class="n">${n}</span><span>${s}<small>${stale ? 'Needs a new run' : done ? 'Done' : n === p.data.step ? 'Next' : ''}</small></span></a></li>`; })}</ol><p><a href="/p/${p.id}/versions">Earlier versions</a><a href="/p/${p.id}/more">Report, download, delete</a></p></nav>`;

export const note = (kind, text, list = []) => html`<div class="note ${kind}" role="${kind === 'bad' ? 'alert' : 'status'}"><p>${text}</p>${list.length ? html`<ul>${list.map((x) => html`<li>${x}</li>`)}</ul>` : ''}</div>`;
export const head = (n, title, todo) => html`<div class="head"><p class="eyebrow">Step ${n} of 8</p><h1>${title}</h1><p class="lead">${todo}</p></div>`;
export const block = (title, body, { id = '', count = null, tone = '' } = {}) => html`<section class="block ${tone}"${id ? raw(` id="${esc(id)}"`) : ''}><h2>${title}${count != null ? html` <span class="count">${count}</span>` : ''}</h2>${body}</section>`;
export const fold = (title, body, open = false, id = '') => html`<details class="fold"${id ? raw(` id="${esc(id)}"`) : ''}${open ? raw(' open') : ''}><summary>${title}</summary><div>${body}</div></details>`;
export const staleNote = (p, n) => (p.data.stale[n] ? html`${note('warn', `This step needs a new run: ${p.data.stale[n]}. Nothing has been changed here by itself.`)}<p>${one(`/p/${p.id}/fits/${n}`, 'I have looked. It still fits', {}, 'plain')}</p>` : '');

let uid = 0;
export function field(name, label, { value = '', type = 'text', hint = '', need = false, rows = 0, options = null, count = 0, place = '', auto = '', more = '' } = {}) {
  const id = `f${++uid % 1e6}`, at = raw(`id="${id}" name="${esc(name)}"${need ? ' required' : ''}${hint ? ` aria-describedby="${id}h"` : ''}${place ? ` placeholder="${esc(place)}"` : ''}${auto ? ` autocomplete="${auto}"` : ''}${count ? ` data-count="${count}"` : ''}${more ? ` ${more}` : ''}`);
  return html`<div class="field"><label for="${id}">${label}</label>${hint ? html`<p class="hint" id="${id}h">${hint}</p>` : ''}${options ? html`<select ${at}>${options.map(([v, t]) => html`<option value="${v}"${String(v) === String(value) ? raw(' selected') : ''}>${t}</option>`)}</select>` : rows ? html`<textarea ${at} rows="${rows}">${value}</textarea>` : html`<input type="${type}" ${at} value="${value}">`}</div>`;
}
export const tick = (name, label, on = false, value = 'yes') => html`<label class="tick"><input type="checkbox" name="${name}" value="${value}"${on ? raw(' checked') : ''}><span>${label}</span></label>`;
export const radio = (name, value, label, on = false, need = true) => html`<label class="tick"><input type="radio" name="${name}" value="${value}"${on ? raw(' checked') : ''}${need ? raw(' required') : ''}><span>${label}</span></label>`;
export const form = (action, body, { files = false, cls = '' } = {}) => html`<form method="post" action="${action}"${files ? raw(' enctype="multipart/form-data"') : ''}${cls ? raw(` class="${cls}"`) : ''}>${body}</form>`;
export const btn = (label, kind = '', attrs = '') => html`<button class="btn ${kind}"${attrs ? raw(` ${attrs}`) : ''}>${label}</button>`;
export const link = (href, label, kind = 'second') => html`<a class="btn ${kind}" href="${href}">${label}</a>`;
export const one = (action, label, fields = {}, kind = 'second') => form(action, html`${Object.entries(fields).map(([k, v]) => html`<input type="hidden" name="${k}" value="${v}">`)}${btn(label, kind)}`, { cls: 'inline' });
let cid = 0;
export const copyBox = (label, text, { rows = 6, shown = true } = {}) => { const id = `c${++cid % 1e6}`; return html`<div class="copy"><textarea id="${id}" readonly rows="${rows}" aria-label="${label}"${shown ? '' : raw(' class="away" tabindex="-1" aria-hidden="true"')}>${text}</textarea><button type="button" class="btn second" data-copy="${id}">${label}</button><span class="said" role="status"></span></div>`; };
/** *text* in the test texts stands for a stressed word. */
export const lines = (t) => raw(esc(t).replace(/\*([^*]+)\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>'));
export const pager = (p, n, ready, why = '') => html`<div class="pager">${n > 1 ? link(`/p/${p.id}/s/${n - 1}`, `Back to step ${n - 1}`) : ''}${n < 8 ? (ready ? link(`/p/${p.id}/s/${n + 1}`, `Go to step ${n + 1}: ${STEPS[n]}`, '') : html`<p class="hint">${why}</p>`) : ''}</div>`;

const RESULT = { done: 'Done', pass: 'Passed', fail: 'Failed', skip: 'Not needed' };
/** The jobs that only a person can do, with a place for the date, a note and (step 8) a picture. */
export function byHand(p, step, { only = null } = {}) {
  return handOf(step).filter((h) => !only || only.includes(h.id)).map((h) => {
    const r = p.data.hands[h.id], test = step === 8;
    return html`<section class="hand ${r ? r.result : ''}" id="${h.id}"><p class="eyebrow">By hand, ${h.id}${r ? html` <span class="state">${RESULT[r.result]} on ${day(r.date)}</span>` : ''}</p><h2>${h.title}</h2>${h.why ? html`<p><strong>Why:</strong> ${lines(fill(p.id, h.why))}</p>` : ''}
<ol>${h.steps.map((s) => html`<li>${lines(fill(p.id, s))}</li>`)}</ol><p class="goodline"><strong>Good result:</strong> ${lines(fill(p.id, h.good))}</p>${h.fail ? html`<p>${lines(fill(p.id, h.fail))}</p>` : ''}${r?.note ? html`<p class="quote">${r.note}</p>` : ''}${r?.shot ? html`<p><a href="/p/${p.id}/file/${r.shot}">Open the screenshot</a></p>` : ''}
${form(`/p/${p.id}/hand/${h.id}`, html`<div class="row">${field('date', 'Date', { type: 'date', value: r?.date || today() })}${field('note', test ? 'Note (needed for “Not needed” and “Failed”)' : 'Note', { value: r?.note || '' })}${test ? field('shot', 'Screenshot', { type: 'file', more: 'accept="image/*"' }) : ''}</div><div class="acts">${test ? html`${btn('Passed', '', 'name="result" value="pass"')}${btn('Failed', 'second', 'name="result" value="fail"')}${btn('Not needed', 'second', 'name="result" value="skip"')}` : btn(r ? 'Save again' : 'Mark as done', r ? 'second' : '', 'name="result" value="done"')}${r ? btn('Clear', 'plain', 'name="result" value="clear"') : ''}</div>`, { files: test })}</section>`;
  });
}
