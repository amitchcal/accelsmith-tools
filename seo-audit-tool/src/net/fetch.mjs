// Opens addresses of other websites. Reads only: GET, no cookies, no forms. Every step is checked before it is taken.
import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import zlib from 'node:zlib';
import { isPublic } from './address.mjs';
import { setting } from '../db.mjs';
import { HOST, PUBLIC_URL } from '../config.mjs';

export const LIMITS = { bytes: 8 * 1024 * 1024, ms: 20000, redirects: 5, gap: 1000 };
/** The tests put a stand-in for the internet here. There is no setting or variable for it, so nobody can switch the protection off from outside. */
let world = { resolve: async (host) => (await dns.lookup(host, { all: true, verbatim: true })).map((x) => x.address), connect: null };
export const useWorld = (w) => { world = { ...world, ...w }; };

export class Refused extends Error { constructor(m) { super(m); this.refused = true; } }
export const token = () => setting('tool_name').normalize('NFKD').replace(/[^A-Za-z0-9]/g, '') || 'SiteCheck';
export const agentName = () => `${token()}/1.0 (website check${setting('owner_reply_email') ? `; ${setting('owner_reply_email')}` : ''})`;
export const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';

const LOCAL = /^(localhost|127\.0\.0\.1)$/;
/** The one exception: the preview folder of the Website Builder on this same computer. Only while this app is itself used on one computer. */
export function isBuilderPreview(url) {
  if (PUBLIC_URL || !['127.0.0.1', '0.0.0.0'].includes(HOST)) return false;
  let u, b; try { u = new URL(url); b = new URL(setting('builder_address') || ''); } catch { return false; }
  return LOCAL.test(b.hostname) && LOCAL.test(u.hostname) && u.protocol === 'http:' && u.port === b.port && !u.username && /^\/v\/[0-9a-f]{48}\//.test(u.pathname);
}

/** Looks an address up and says where to connect, or refuses in plain words. */
export async function check(url, home = null) {
  let u; try { u = new URL(url); } catch { throw new Refused('This is not a web address.'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new Refused('Only addresses with http or https can be read.');
  if (u.username || u.password) throw new Refused('Addresses with a user name in them are not opened.');
  if (home && isBuilderPreview(home)) { // stays inside the same preview folder
    const folder = (x) => /^\/v\/[0-9a-f]{48}\//.exec(x.pathname)?.[0], h = new URL(home);
    if (isBuilderPreview(url) && folder(u) === folder(h)) return { u, ip: '127.0.0.1' };
  }
  if (u.port && !['80', '443'].includes(u.port)) throw new Refused(`The address uses the port ${u.port}. Only the usual ports 80 and 443 are opened.`);
  const host = u.hostname.replace(/^\[|\]$/g, ''), inside = 'This address leads to a private or internal network. The app opens only public websites.';
  if (net.isIP(host)) { if (!isPublic(host)) throw new Refused(inside); return { u, ip: host }; }
  if (/(^|\.)(localhost|local|internal|lan|home\.arpa)$/i.test(host) || !host.includes('.')) throw new Refused(inside);
  let ips; try { ips = await world.resolve(host); } catch { const e = new Error(`The address ${host} was not found. Is it written correctly?`); e.unknown = true; throw e; }
  if (!ips.length || !ips.every(isPublic)) throw new Refused(inside);
  return { u, ip: ips.find((x) => net.isIPv4(x)) || ips[0] };
}

const unpack = { gzip: zlib.createGunzip, 'x-gzip': zlib.createGunzip, deflate: zlib.createInflate, br: zlib.createBrotliDecompress };
/** One request without following redirects. body: read the content, or stop after the headers. Returns { status, headers, body, cut, bytes } */
async function once(url, { agent, body = true, home }) {
  const { u, ip } = await check(url, home), { lib = u.protocol === 'https:' ? https : http, ...to } = world.connect?.(ip, u) || {};
  return new Promise((ok, no) => {
    let over = false, timer; const end = (f, v) => { if (over) return; over = true; clearTimeout(timer); f(v); };
    const req = lib.request(u, { method: 'GET', agent: false, // a new connection each time, to exactly the address that was checked
      lookup: (h, o, cb) => (o?.all ? cb(null, [{ address: ip, family: net.isIP(ip) }]) : cb(null, ip, net.isIP(ip))),
      headers: { Host: u.host, 'User-Agent': agent, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Encoding': 'gzip, deflate, br', 'Accept-Language': 'en-IN,en;q=0.8', Connection: 'close' }, ...to }, (res) => {
      const done = (more) => { req.destroy(); end(ok, { status: res.statusCode, headers: res.headers, body: Buffer.alloc(0), bytes: 0, cut: false, ...more }); };
      const type = String(res.headers['content-type'] || '');
      if (!body || (res.statusCode >= 300 && res.statusCode < 400) || (body === 'text' && type && !/html|xml|text|json|gzip/i.test(type))) return done();
      const enc = String(res.headers['content-encoding'] || '').trim().toLowerCase(), z = unpack[enc]?.(), out = z ? res.pipe(z) : res, parts = []; let n = 0;
      out.on('data', (c) => { n += c.length; if (n > LIMITS.bytes) { parts.push(c.subarray(0, c.length - (n - LIMITS.bytes))); return done({ body: Buffer.concat(parts), bytes: LIMITS.bytes, cut: true }); } parts.push(c); });
      out.on('end', () => done({ body: Buffer.concat(parts), bytes: n }));
      const bad = () => (parts.length ? done({ body: Buffer.concat(parts), bytes: n, cut: true }) : end(no, new Error('The answer broke off.')));
      out.on('error', bad); res.on('error', bad); res.on('aborted', bad);
    });
    timer = setTimeout(() => { req.destroy(); end(no, Object.assign(new Error('No answer within 20 seconds.'), { slow: true })); }, LIMITS.ms);
    req.on('error', (e) => end(no, Object.assign(new Error(said(e)), { code: e.code })));
    req.end();
  });
}
const said = (e) => (/CERT|SELF_SIGNED|ALTNAME|UNABLE_TO_VERIFY/.test(e.code || '') ? 'The security certificate of this address is not valid.' : { ECONNREFUSED: 'The server refuses the connection.', ECONNRESET: 'The server closed the connection.', ENOTFOUND: 'This address was not found.' }[e.code] || 'The server does not answer.');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** A reader for one website: one request at a time, at least a second apart, slower when the site asks for it. */
export class Reader {
  constructor({ home = '', gap = LIMITS.gap, stopped = () => false } = {}) { this.home = home; this.gap = gap; this.last = 0; this.turned = 0; this.count = 0; this.stopped = stopped; }
  async #one(url, o) {
    for (;;) {
      const pause = this.last + this.gap - Date.now(); if (pause > 0) await wait(pause);
      if (this.stopped()) throw Object.assign(new Error('Stopped by you.'), { stop: true });
      this.count++; let r; try { r = await once(url, { ...o, home: this.home }); } finally { this.last = Date.now(); }
      if (![429, 503].includes(r.status) || o.probe) { this.turned = 0; return r; }
      if (++this.turned >= 5) throw Object.assign(new Error(`The site answered “too many requests” or “not available” five times in a row (${r.status}).`), { stop: true });
      const h = r.headers['retry-after'], s = /^\d+$/.test(h || '') ? Number(h) : h ? (Date.parse(h) - Date.now()) / 1000 : 5;
      this.gap = Math.min(Math.max(this.gap, 500) * 2, 10000); if (LIMITS.gap) await wait(Math.min(Math.max(s || 5, 1), 60) * 1000);
    }
  }
  /** Follows at most five redirects. Returns { asked, final, steps:[{from,status,to}], status, headers, body, bytes, cut } or { asked, status:null, error, refused } */
  async get(url, o = {}) {
    const steps = []; let at = url; const opt = { agent: agentName(), body: true, ...o };
    for (;;) {
      let r; try { r = await this.#one(at, opt); } catch (e) { if (e.stop) throw e; return { asked: url, final: at, steps, status: null, headers: {}, body: Buffer.alloc(0), bytes: 0, error: e.message, refused: !!e.refused, unknown: !!e.unknown, code: e.code }; }
      const to = r.status >= 300 && r.status < 400 && r.headers.location; if (!to) return { asked: url, final: at, steps, ...r };
      let next; try { next = new URL(to, at).href; } catch { return { asked: url, final: at, steps, ...r, error: 'The redirect names no usable address.' }; }
      steps.push({ from: at, status: r.status, to: next });
      if (steps.length > LIMITS.redirects) return { asked: url, final: next, steps, ...r, status: null, error: 'More than five redirects one after the other.' };
      if (opt.allow && !opt.allow(next)) return { asked: url, final: next, steps, ...r, left: true };
      at = next;
    }
  }
}
