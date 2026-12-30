// The four addresses of the direct link. Only the Website Builder that knows the key may use them. Contract "site-loop/1.0".
import { audit, setting, sha256 } from '../db.mjs';
import { body, json, sameText, send } from '../http.mjs';
import { FormatError, makeResult, readFix, readRequest } from '../contract.mjs';
import { accepted, changeAudit } from '../db.mjs';
import { begin, OVER, progressOf, takeFix } from '../work.mjs';
import { base } from './kit.mjs';

const no = (res, status, message, field) => json(res, status, { error: message, message, ...(field ? { field } : {}) });
/** "needs_reading" waits for the owner. While the paid way is at work, nobody has to wait for the owner. */
export const stateOf = (a) => (a.state === 'needs_reading' && a.data.api_running ? 'checking' : a.state);
export function linkRoutes(r) {
  const on = (method, path, fn) => r.on(method, `/api/link/v1${path}`, true, async (ctx) => {
    const k = setting('link_key'), m = /^Bearer (\S+)$/.exec(ctx.req.headers.authorization || ''); if (!k || !m || !sameText(sha256(m[1]), k.hash)) return no(ctx.res, 401, 'The key is missing or wrong.');
    try { await fn(ctx); } catch (e) { if (e instanceof FormatError || e.status === 400) return no(ctx.res, 400, e.message, e.field); if (e.status === 413) return no(ctx.res, 413, 'The request is too large.'); console.error(e); no(ctx.res, 500, 'The Audit Tool could not do this because of a fault of its own.'); }
  });
  const known = (ctx) => { const a = audit(ctx.params.run); if (!a) no(ctx.res, 404, 'This audit does not exist here.'); return a; }, read = async (ctx) => (await body(ctx.req, 2 * 1024 * 1024)).toString('utf8');
  on('POST', '/audits', async (ctx) => { const q = readRequest(await read(ctx)); if (!q.address) throw new FormatError('address', 'The field “address” is null. Over the link the site must have an address. Pass the files by hand instead.'); json(ctx.res, 202, { run_id: (await begin(q, { via: 'link' })).run_id }); });
  on('GET', '/audits/:run', (ctx) => { const a = known(ctx); if (a) json(ctx.res, 200, { run_id: a.run_id, state: stateOf(a), pages_read: progressOf(a.run_id)?.pages ?? a.data.model?.pages_read ?? 0, audit_url: `${base()}/a/${a.run_id}`, message: a.data.message || a.data.api_error || '' }); });
  on('GET', '/audits/:run/result', (ctx) => { const a = known(ctx); if (!a) return; if (!OVER.includes(a.state) || a.state === 'needs_reading') return no(ctx.res, 409, a.state === 'needs_reading' ? 'The checks that need reading have no result yet.' : 'The audit is still running.'); changeAudit(a.run_id, (d) => { d.fetched_at ||= new Date().toISOString(); d.done[6] = true; if (d.previous) d.done[7] = true; }); json(ctx.res, 200, makeResult(a, accepted(a.site_id))); });
  on('POST', '/audits/:run/fix-result', async (ctx) => { const a = known(ctx); if (!a) return; const f = readFix(await read(ctx)); if (f.run_id !== a.run_id) throw new FormatError('run_id', 'The field “run_id” names another audit than the address.'); takeFix(a.run_id, f); send(ctx.res, 204, ''); });
}
