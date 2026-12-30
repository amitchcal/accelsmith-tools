// Shared by the ten steps: finding the audit, and acting on a form.
import os from 'node:os';
import { audit } from '../db.mjs';
import { Fault, readForm, redirect } from '../http.mjs';
import { complain, say } from '../views/ui.mjs';
import { HOST, PORT, PUBLIC_URL } from '../config.mjs';

const lan = () => Object.values(os.networkInterfaces()).flat().find((n) => n && n.family === 'IPv4' && !n.internal && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(n.address))?.address;
/** online = anyone with the address; wifi = devices in the same network; here = only this computer */
export const reach = () => (PUBLIC_URL ? 'online' : HOST === '0.0.0.0' && lan() ? 'wifi' : 'here');
export const base = () => PUBLIC_URL || (reach() === 'wifi' ? `http://${lan()}:${PORT}` : `http://localhost:${PORT}`);
export const find = (run) => { const a = audit(run); if (!a) throw new Fault('This check does not exist (any more).', 404); return a; };
export const text = (v, n = 300) => String(v ?? '').replace(/\r/g, '').trim().slice(0, n);
export const lines = (v, max = 10) => { const l = text(v, 6000).split('\n').map((x) => x.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim().slice(0, 300)).filter(Boolean); if (l.length > max) throw new Fault(`Please enter at most ${max} lines. There are ${l.length}.`); return l; };
/** fn returns { say, bad, list, to } or nothing. A mistake is shown on the page the owner came from. */
export function act(r, path, fn) {
  r.on('POST', path, false, async (ctx) => {
    const got = await readForm(ctx.req), from = (() => { try { const u = new URL(ctx.req.headers.referer); return u.host === ctx.req.headers.host ? u.pathname + u.search : ''; } catch { return ''; } })() || '/'; let to = from;
    try { const o = (await fn({ ...ctx, f: got.fields, files: got.files, a: ctx.params.run ? find(ctx.params.run) : null })) || {}; if (ctx.res.headersSent) return; if (o.bad) complain(o.bad, o.list); else if (o.say) say(o.say, o.list); to = o.to || from; } catch (e) {
      if (e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError) { console.error(e); complain('This did not work, because of a fault in the app. Your data has not been changed.'); } else complain(e.message, e.list || []);
    } redirect(ctx.res, to);
  });
}
