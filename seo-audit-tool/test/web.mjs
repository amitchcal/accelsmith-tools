// A small stand-in for the internet: names are looked up in a table, and every connection ends at a server in the test itself.
import http from 'node:http';
import { useWorld, LIMITS } from '../src/net/fetch.mjs';

export async function web(sites, { gap = 0 } = {}) {
  LIMITS.gap = gap; const seen = [];
  const srv = http.createServer((q, r) => { const host = (q.headers.host || '').replace(/:\d+$/, ''), secure = q.headers['x-test-secure'] === 'yes'; seen.push({ host, path: q.url, secure, agent: q.headers['user-agent'], at: Date.now(), method: q.method }); const s = sites[host]; if (!s?.handle) { r.writeHead(500); return r.end('no such site in the test'); } s.handle(q, r, { secure, path: q.url }); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const port = srv.address().port;
  useWorld({ resolve: async (h) => { const s = sites[h]; if (!s) throw new Error('ENOTFOUND'); return typeof s.ip === 'function' ? s.ip() : [].concat(s.ip || '93.184.216.34'); },
    connect: (ip, u) => ({ lib: { request: (url, o, cb) => { const { lookup, ...rest } = o; return http.request({ ...rest, host: '127.0.0.1', port: sites[u.hostname]?.noTls && u.protocol === 'https:' ? 1 : port, path: u.pathname + u.search, headers: { ...o.headers, 'x-test-secure': u.protocol === 'https:' ? 'yes' : 'no' } }, cb); } } }) });
  return { seen, stop: () => new Promise((ok) => { srv.closeAllConnections(); srv.close(ok); }) };
}
/** Serves a map of files like a plain web server. */
export const files = (map, more = {}) => ({ ...more, handle: (q, r, x) => {
  if (more.first?.(q, r, x)) return; const p = decodeURIComponent(q.url.split('?')[0]).slice(1), n = p === '' || p.endsWith('/') ? `${p}index.html` : p;
  if (!x.secure && !more.plain) { r.writeHead(301, { Location: `https://${q.headers.host}${q.url}` }); return r.end(); }
  if (!map.has(n)) { if (map.has(`${n}/index.html`)) { r.writeHead(301, { Location: `/${n}/` }); return r.end(); } r.writeHead(404, { 'Content-Type': 'text/html' }); return r.end('<title>Nothing here</title>'); }
  r.writeHead(200, { 'Content-Type': n.endsWith('.html') ? 'text/html; charset=utf-8' : n.endsWith('.xml') ? 'application/xml' : n.endsWith('.txt') ? 'text/plain' : 'image/png', ...(more.headers || {}) }); r.end(map.get(n)); } });
export const html = (title, body, head = '') => `<!doctype html><html lang="en"><head><title>${title}</title><meta name="viewport" content="width=device-width">${head}</head><body><main>${body}</main></body></html>`;
