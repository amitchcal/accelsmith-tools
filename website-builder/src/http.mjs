// A small web server layer: addresses, forms, files, sign-in. No framework, so there is little to keep up to date.
import http from 'node:http';
import { scryptSync, timingSafeEqual, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA, PUBLIC_URL } from './config.mjs';
import { db, secret, setSetting, setting, sha256 } from './db.mjs';

/* ---------- HTML with safe insertion ---------- */
export class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const raw = (s) => new Html(String(s ?? ''));
const put = (v) => (v instanceof Html ? v.s : Array.isArray(v) ? v.map(put).join('') : v === false || v == null || v === true ? '' : esc(v));
export const html = (parts, ...vals) => new Html(parts.reduce((a, p, i) => a + p + (i < vals.length ? put(vals[i]) : ''), ''));

/* ---------- answers to the browser ---------- */
export class Fault extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
export const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2', ttf: 'font/ttf', xml: 'application/xml; charset=utf-8', txt: 'text/plain; charset=utf-8', pdf: 'application/pdf', zip: 'application/zip', ico: 'image/x-icon', php: 'text/plain; charset=utf-8' };
export const typeOf = (name) => TYPES[name.split('.').pop().toLowerCase()] || 'application/octet-stream';
export function send(res, status, body, headers = {}) {
  const b = Buffer.isBuffer(body) ? body : Buffer.from(body instanceof Html ? body.s : String(body ?? ''));
  res.writeHead(status, { 'Content-Type': TYPES.html, 'Content-Length': b.length, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store', ...headers });
  res.end(res.req?.method === 'HEAD' ? undefined : b);
}
export const download = (res, name, body, type) => send(res, 200, body, { 'Content-Type': type || typeOf(name), 'Content-Disposition': `attachment; filename="${name.replace(/[^\w. -]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}` });
export const redirect = (res, to, headers = {}) => { res.writeHead(303, { Location: to, 'Cache-Control': 'no-store', ...headers }); res.end(); };
export const json = (res, status, v) => send(res, status, JSON.stringify(v), { 'Content-Type': TYPES.json });

/* ---------- reading what the browser sends ---------- */
const LIMIT = 80 * 1024 * 1024;
export async function body(req, limit = LIMIT) {
  const parts = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > limit) throw new Fault('These files are too large together. Send them in smaller groups, at most 80 MB at a time.', 413); parts.push(c); }
  return Buffer.concat(parts);
}
/** Returns { fields: {name: value or list}, files: [{field, name, bytes}] } */
export async function readForm(req) {
  const type = req.headers['content-type'] || '', buf = await body(req), fields = {}, files = [];
  const add = (k, v) => { if (k in fields) fields[k] = [].concat(fields[k], v); else fields[k] = v; };
  if (type.startsWith('application/json')) return { fields: JSON.parse(buf.toString('utf8') || '{}'), files };
  if (type.startsWith('multipart/form-data')) {
    const data = await new Response(buf, { headers: { 'content-type': type } }).formData();
    for (const [k, v] of data) {
      if (typeof v === 'string') add(k, v);
      else if (v.size || v.name) files.push({ field: k, name: v.name || 'file', bytes: Buffer.from(await v.arrayBuffer()) });
    }
    return { fields, files: files.filter((f) => f.name && f.bytes.length) };
  }
  for (const [k, v] of new URLSearchParams(buf.toString('utf8'))) add(k, v);
  return { fields, files };
}
export const cookies = (req) => Object.fromEntries((req.headers.cookie || '').split(/;\s*/).filter(Boolean).map((c) => { const i = c.indexOf('='); return [c.slice(0, i), decodeURIComponent(c.slice(i + 1))]; }));
export const list = (v) => (v == null || v === '' ? [] : [].concat(v));

/* ---------- the owner's passcode ---------- */
export const setupCode = () => {
  if (process.env.SETUP_CODE) return process.env.SETUP_CODE;
  const f = path.join(DATA, 'setup-code.txt');
  if (!fs.existsSync(f)) fs.writeFileSync(f, randomBytes(4).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(f, 'utf8').trim();
};
const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);
export const hasPasscode = () => !!setting('passcode');
export function setPasscode(code) {
  if (String(code).length < 8) throw new Fault('The passcode needs at least 8 characters.');
  const salt = randomBytes(16);
  setSetting('passcode', { salt: salt.toString('hex'), hash: scryptSync(String(code), salt, 32).toString('hex') });
}
export function checkPasscode(code) {
  const p = setting('passcode');
  return !!p && same(scryptSync(String(code), Buffer.from(p.salt, 'hex'), 32), Buffer.from(p.hash, 'hex'));
}
export const sameText = (a, b) => same(Buffer.from(sha256(String(a))), Buffer.from(sha256(String(b))));

/** Five wrong tries from one network address lock it for 15 minutes. */
export function guard(address) {
  const r = db.prepare('SELECT * FROM attempt WHERE address=?').get(address);
  if (r?.until && r.until > new Date().toISOString()) throw new Fault('Too many wrong tries. Please wait 15 minutes and try again.', 429);
}
export function wrongTry(address) {
  const r = db.prepare('SELECT * FROM attempt WHERE address=?').get(address);
  const expired = r?.until && r.until <= new Date().toISOString();
  const count = (r && !expired ? r.count : 0) + 1;
  db.prepare('INSERT INTO attempt VALUES(?,?,?) ON CONFLICT(address) DO UPDATE SET count=excluded.count, until=excluded.until').run(address, count, count >= 5 ? new Date(Date.now() + 15 * 60e3).toISOString() : null);
}
export const clearTries = (address) => db.prepare('DELETE FROM attempt WHERE address=?').run(address);

const DAYS = 30;
export function startSession() {
  const s = secret();
  db.prepare('DELETE FROM session WHERE until<?').run(new Date().toISOString());
  db.prepare('INSERT INTO session VALUES(?,?)').run(sha256(s), new Date(Date.now() + DAYS * 864e5).toISOString());
  return `sb=${s}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${DAYS * 86400}${PUBLIC_URL.startsWith('https') ? '; Secure' : ''}`;
}
export function signedIn(req) {
  const s = cookies(req).sb;
  return !!s && !!db.prepare('SELECT 1 FROM session WHERE hash=? AND until>?').get(sha256(s), new Date().toISOString());
}
export const endSession = (req) => { const s = cookies(req).sb; if (s) db.prepare('DELETE FROM session WHERE hash=?').run(sha256(s)); return 'sb=; Path=/; Max-Age=0'; };

/** A form on another website must not be able to act here. */
export function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o || o === 'null') return req.headers['sec-fetch-site'] ? ['same-origin', 'none'].includes(req.headers['sec-fetch-site']) : !o;
  try { return new URL(o).host === req.headers.host || (PUBLIC_URL && o === new URL(PUBLIC_URL).origin); } catch { return false; }
}

/* ---------- addresses ---------- */
export class Router {
  routes = [];
  on(method, pattern, open, fn) { this.routes.push({ method, open, fn, re: new RegExp(`^${pattern.replace(/:(\w+)\*/g, '(?<$1>.*)').replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`) }); return this; }
  match(method, p) { for (const r of this.routes) { if (r.method !== method) continue; const m = r.re.exec(p); if (m) return { ...r, params: { ...m.groups } }; } return null; }
}
export function serve(router, { onFault, signIn }) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    try {
      let p;
      try { p = decodeURIComponent(url.pathname); } catch { throw new Fault('This address cannot be read.', 400); }
      const r = router.match(req.method === 'HEAD' ? 'GET' : req.method, p);
      if (!r) throw new Fault('There is nothing at this address.', 404);
      if (!r.open && !signedIn(req)) return signIn(req, res, url);
      if (req.method === 'POST' && !sameOrigin(req)) throw new Fault('This request came from another website and was not carried out.', 403);
      const ctx = { req, res, url, q: url.searchParams, params: r.params, address: req.socket.remoteAddress || '' };
      if (process.env.TRUST_PROXY && req.headers['x-forwarded-for']) ctx.address = String(req.headers['x-forwarded-for']).split(',')[0].trim();
      await r.fn(ctx);
      if (!res.writableEnded && !res.headersSent) throw new Fault('This step gave no answer.', 500);
    } catch (e) {
      if (res.headersSent) return res.end();
      if (!e.status && !e.todo) console.error(e);
      onFault(req, res, e);
    }
  });
}
