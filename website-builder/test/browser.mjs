// A very small stand-in for a browser: keeps the cookie, reads pages with jsdom, fills in forms as they stand on the page and sends them.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ANTHROPIC|CLAUDE)/.test(k))); // no sign-in of this computer reaches the tested app
export async function startServer(env = {}) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'site-builder-e2e-')), port = 20000 + Math.floor(Math.random() * 20000);
  const p = spawn(process.execPath, ['server.mjs'], { cwd: new URL('..', import.meta.url), env: { ...clean, SITE_BUILDER_DATA: data, PORT: String(port), HOST: '127.0.0.1', SETUP_CODE: 'test-setup', PUBLIC_URL: '', ...env } });
  let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 100 && !/running/.test(out); i++) await new Promise((r) => setTimeout(r, 100));
  if (!/running/.test(out)) throw new Error(out);
  return { url: `http://127.0.0.1:${port}`, data, out: () => out, stop: () => new Promise((r) => { p.once('exit', r); p.kill(); }) };
}
export class Browser {
  constructor(base) { this.base = base; this.cookie = ''; this.at = '/'; this.seen = []; }
  async raw(url, o = {}) {
    const u = new URL(url, this.base + this.at), r = await fetch(u, { redirect: 'manual', ...o, headers: { cookie: this.cookie, referer: this.base + this.at, 'sec-fetch-site': 'same-origin', ...(o.method === 'POST' ? { origin: this.base } : {}), ...(o.headers || {}) } });
    const c = r.headers.get('set-cookie'); if (c) this.cookie = c.split(';')[0]; return r;
  }
  async go(url, o) {
    let r = await this.raw(url, o), u = new URL(url, this.base + this.at), n = 0;
    while (r.status === 303 && n++ < 6) { u = new URL(r.headers.get('location'), u); r = await this.raw(u.href); }
    this.at = u.pathname + u.search; this.status = r.status; this.html = await r.text(); this.dom = new JSDOM(this.html).window.document; this.seen.push(this.at); return this;
  }
  text() { return (this.dom.querySelector('main') || this.dom.body).textContent.replace(/\s+/g, ' ').trim(); }
  note(kind = '') { return [...this.dom.querySelectorAll(`.note${kind ? `.${kind}` : ''}`)].map((x) => x.textContent.replace(/\s+/g, ' ').trim()); }
  has(sel) { return !!this.dom.querySelector(sel); }
  /** match: the action (its end) of the form. values: what a person changes. o.button: the value of the pressed button. o.files: {field: [[name, bytes]]} */
  async submit(match, values = {}, o = {}) {
    const all = [...this.dom.querySelectorAll('form')].filter((f) => (f.getAttribute('action') || '').endsWith(match)), f = all[o.nth || 0];
    if (!f) throw new Error(`No form "${match}" on ${this.at}. There are: ${[...this.dom.querySelectorAll('form')].map((x) => x.getAttribute('action')).join(', ')}`);
    const d = [];
    for (const e of f.elements) {
      if (!e.name || e.disabled || ['BUTTON', 'FIELDSET'].includes(e.tagName) || e.type === 'file') continue;
      if (['checkbox', 'radio'].includes(e.type) && !e.checked) continue;
      d.push([e.name, e.value]);
    }
    let out = d; for (const [k, v] of Object.entries(values)) { if (![...f.elements].some((e) => e.name === k)) throw new Error(`The form "${match}" has no field "${k}".`); out = out.filter(([n]) => n !== k); if (v !== null) for (const x of [].concat(v)) out.push([k, x]); }
    for (const e of f.elements) if (e.required && !['file', 'radio'].includes(e.type) && !out.some(([n, v]) => n === e.name && String(v).trim())) throw new Error(`"${e.name}" must be filled in ("${match}").`);
    if (o.button) { const b = [...f.querySelectorAll('button')].find((x) => x.value === o.button); if (!b) throw new Error(`No button "${o.button}".`); out.push([b.name, b.value]); }
    if ((f.getAttribute('method') || 'get').toLowerCase() === 'get') return this.go(`${f.getAttribute('action')}?${new URLSearchParams(out)}`);
    let body; if (f.enctype === 'multipart/form-data' || f.getAttribute('enctype')) { body = new FormData(); for (const [k, v] of out) body.append(k, v); for (const [k, l] of Object.entries(o.files || {})) for (const [n, b] of l) body.append(k, new Blob([b]), n); } else body = new URLSearchParams(out);
    return this.go(f.getAttribute('action'), { method: 'POST', body });
  }
}
