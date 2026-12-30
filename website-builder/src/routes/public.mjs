// Pages without a passcode: the client's form, the preview, the review copy, and the files the screens need. Each client address holds a long secret.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ASSETS, HOST, PORT, PUBLIC_URL, ROOT } from '../config.mjs';
import { addRow, project, projectBySecret, rows, setting } from '../db.mjs';
import { body, esc, Fault, json, readForm, redirect, send, TYPES, typeOf } from '../http.mjs';
import { formPage, libFile } from '../views/form-page.mjs';
import * as W from '../work.mjs';
import { receive } from '../flow.mjs';
import { say } from '../views/ui.mjs';

/* ---------- addresses to hand out ---------- */
const lan = () => Object.values(os.networkInterfaces()).flat().find((n) => n && n.family === 'IPv4' && !n.internal && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(n.address))?.address;
export const base = () => PUBLIC_URL || (HOST === '0.0.0.0' && lan() ? `http://${lan()}:${PORT}` : `http://localhost:${PORT}`);
/** online = anyone with the address; wifi = devices in the same network; here = only this computer */
export const reachOf = () => (PUBLIC_URL ? 'online' : HOST === '0.0.0.0' && lan() ? 'wifi' : 'here');
export const formUrl = (p) => `${base()}/f/${p.data.form_secret}`;
export const previewUrl = (p) => `${base()}/v/${p.data.preview_secret}/`;
export const reviewUrl = (p) => `${base()}/r/${p.data.preview_secret}/`;

export function formConfig(p, mode, more = {}) {
  const o = p.data.options || {};
  return { mode, form: W.formOf(p), form_mark: p.data.form_mark || '', client: p.data.client, project_key: p.key, owner: setting('owner_business'), send_to: setting('owner_reply_email'), known: o.known || {}, answers: {}, files: [], ...more };
}
const FORM_CSP = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'";
export const sendForm = (res, p, mode, more) => send(res, 200, formPage(formConfig(p, mode, more)), { 'Content-Security-Policy': FORM_CSP });

const safeFile = (dir, name) => { const f = path.join(dir, name); if (!f.startsWith(dir + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) throw new Fault('There is nothing at this address.', 404); return f; };
const still = { 'Cache-Control': 'public, max-age=3600' };

/** One file of a build, as it would be served. prefix = where the preview sits. */
export function siteFile(res, p, n, rel, prefix, { inject = '', csp = true } = {}) {
  const dir = W.buildDir(p.id, n), clean = rel.replace(/^\/+/, '');
  const at = path.resolve(dir, clean); if (at !== path.resolve(dir) && !at.startsWith(path.resolve(dir) + path.sep)) throw new Fault('There is nothing at this address.', 404);
  const head = {}; const ht = path.join(dir, '.htaccess');
  if (csp && fs.existsSync(ht)) { const m = /Content-Security-Policy "([^"]+)"/.exec(fs.readFileSync(ht, 'utf8')); if (m) head['Content-Security-Policy'] = m[1]; }
  const hidden = /(^|\/)\./.test(clean) || /\.php$/.test(clean);
  let f = at; const isDir = fs.existsSync(f) && fs.statSync(f).isDirectory();
  if (isDir && !hidden && clean && !clean.endsWith('/')) return redirect(res, `${prefix}${clean}/`);
  if (isDir) f = path.join(f, 'index.html');
  if (hidden || !fs.existsSync(f)) {
    // the 404 page uses addresses from the root, so they get the place of the preview in front
    const h = fs.existsSync(path.join(dir, '404.html')) ? fs.readFileSync(path.join(dir, '404.html'), 'utf8').replace(/((?:href|src|action|srcset)=")\/(?!\/)/g, `$1${prefix}`) : 'Not found';
    return send(res, 404, h, { ...head, 'X-Robots-Tag': 'noindex, nofollow' });
  }
  if (!f.endsWith('.html')) return send(res, 200, fs.readFileSync(f), { 'Content-Type': typeOf(f), 'Cache-Control': 'private, max-age=60' });
  let h = W.asTest(fs.readFileSync(f, 'utf8')); if (inject) h = h.replace('<head>', `<head>${inject}`);
  return send(res, 200, h, head);
}
const preview = (secret) => { const p = projectBySecret('preview', secret); if (!p) throw new Fault('This address is not valid, or it has been switched off.', 404); const b = W.buildOf(p.id); if (!b) throw new Fault('There is no first version yet.', 404); return { p, b }; };
const testAnswer = (ctx) => { const said = 'Test only. Nothing was sent.'; return /json/.test(ctx.req.headers.accept || '') ? json(ctx.res, 200, { ok: true, message: said }) : send(ctx.res, 200, `<!doctype html><html lang="en-IN"><meta charset="utf-8"><title>Test</title><p>${esc(said)}</p><p><a href="./contact/">Back to the page</a></p>`); };

const seen = new Map(); // how often one address wrote within ten minutes
function slow(address, max) { const t = Date.now(), l = (seen.get(address) || []).filter((x) => t - x < 600e3); if (l.length >= max) throw new Fault('That was a lot in a short time. Please wait ten minutes.', 429); l.push(t); seen.set(address, l); if (seen.size > 5000) seen.clear(); }

export function publicRoutes(r) {
  r.on('GET', '/public/:name', true, ({ res, params }) => { const f = safeFile(path.join(ROOT, 'public'), params.name); send(res, 200, fs.readFileSync(f), { 'Content-Type': typeOf(f), 'Cache-Control': 'no-cache' }); });
  r.on('GET', '/lib/:name.js', true, ({ res, params }) => { if (!['pdflib', 'fontkit'].includes(params.name)) throw new Fault('There is nothing at this address.', 404); send(res, 200, libFile(params.name), { 'Content-Type': TYPES.js, ...still }); });
  r.on('GET', '/assets/fonts/:name', true, ({ res, params }) => { const f = safeFile(path.join(ASSETS, 'fonts'), params.name); send(res, 200, fs.readFileSync(f), { 'Content-Type': typeOf(f), ...still }); });
  r.on('GET', '/favicon.ico', true, ({ res }) => redirect(res, '/public/icon.svg'));
  r.on('GET', '/robots.txt', true, ({ res }) => send(res, 200, 'User-agent: *\nDisallow: /\n', { 'Content-Type': TYPES.txt }));

  /* the client's form */
  const client = (secret) => { const p = projectBySecret('form', secret); if (!p) throw new Fault('This form is closed. Please ask the person who sent you the address.', 404); return p; };
  r.on('GET', '/f/:secret', true, ({ res, params }) => { const p = client(params.secret); sendForm(res, p, 'client', { send_url: `/f/${params.secret}/send` }); });
  r.on('POST', '/f/:secret/send', true, async (ctx) => {
    const p = client(ctx.params.secret); slow(ctx.address, 12);
    const got = await receive(p.id, `${p.key}-answers.pdf`, await body(ctx.req, 25 * 1024 * 1024));
    if (got.bad) return json(ctx.res, 400, { error: got.said });
    say(`New answers from ${p.data.client} have come in.`); json(ctx.res, 200, { ok: true });
  });

  /* the first version, for anyone who has the address */
  for (const [k, inject] of [['v', ''], ['r', '<link rel="stylesheet" href="/public/review.css"><script src="/public/review.js" defer></script>']]) {
    r.on('GET', `/${k}/:secret`, true, ({ res, params }) => redirect(res, `/${k}/${params.secret}/`));
    r.on('GET', `/${k}/:secret/:rel*`, true, ({ res, params }) => { const { p, b } = preview(params.secret); siteFile(res, p, b.number, params.rel, `/${k}/${params.secret}/`, { inject }); });
    r.on('POST', `/${k}/:secret/contact.php`, true, (ctx) => { preview(ctx.params.secret); testAnswer(ctx); });
  }
  r.on('POST', '/r/:secret/point', true, async (ctx) => {
    const { p, b } = preview(ctx.params.secret); slow(ctx.address, 60);
    const { fields: f } = await readForm(ctx.req), t = (v, n) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n), want = t(f.want, 1000);
    if (!want) return json(ctx.res, 400, { message: 'Please write what should change.' });
    if (rows(p.id, 'review_point').length >= 400) return json(ctx.res, 400, { message: 'There are too many notes already. Please send the rest in a message.' });
    addRow(p.id, 'review_point', { round: project(p.id).data.round || 1, page: t(f.page, 120) || '/', section: t(f.section, 80), about: t(f.about, 120), want, by: t(f.name, 80) || 'client', state: 'open', from: 'preview', build: b.name });
    json(ctx.res, 200, { ok: true, message: 'Thank you. Your note has been kept.' });
  });
}
