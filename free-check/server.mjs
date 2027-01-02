// The app on your computer. It listens only to this computer and sends nothing out.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { build } from './src/build.mjs';
import { inspect } from './src/check.mjs';
import * as store from './src/store.mjs';

const PORT = Number(process.env.PORT || 4330);
const FILES = { '/': ['maker/index.html', 'text/html'], '/maker.js': ['maker/maker.js', 'text/javascript'], '/maker.css': ['maker/maker.css', 'text/css'], '/check.mjs': ['src/check.mjs', 'text/javascript'], '/figtree.woff2': ['assets/fonts/figtree-latin.woff2', 'font/woff2'], '/figtree-ext.woff2': ['assets/fonts/figtree-latin-ext.woff2', 'font/woff2'] };
const body = async (req) => { let size = 0; const parts = []; for await (const p of req) { size += p.length; if (size > 2e6) throw new Error('That is too much text for one check.'); parts.push(p); } return JSON.parse(Buffer.concat(parts).toString('utf8')); };

export async function handle(req, res) {
  const send = (code, value, type = 'application/json') => { res.writeHead(code, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(type === 'application/json' ? JSON.stringify(value) : value); };
  try {
    // Another website must not be able to use this app through your browser.
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')) return send(403, { error: 'Open the app at http://localhost:4330' });
    if (req.method !== 'GET' && req.headers.origin !== `http://${req.headers.host}`) return send(403, { error: 'This request did not come from the app.' });
    const { pathname, searchParams } = new URL(req.url, 'http://localhost');
    const [, area, id, act] = pathname.split('/');
    if (req.method === 'GET' && FILES[pathname]) { const [f, type] = FILES[pathname]; res.writeHead(200, { 'content-type': type.startsWith('font') ? type : `${type}; charset=utf-8`, 'cache-control': 'no-store' }); return res.end(fs.readFileSync(path.join(store.ROOT, f))); }
    if (pathname === '/all' && req.method === 'GET') return send(200, { offers: store.offers(), brands: store.brands() });
    if (area === 'try' && req.method === 'GET') {
      const offer = store.offer(id);
      if (!offer) return send(404, 'There is no such check.', 'text/plain');
      try { return send(200, build(offer, store.brands()[offer.brand]), 'text/html'); } catch (e) { return send(200, `<meta charset="utf-8"><body style="font:17px/1.6 system-ui;padding:24px"><p><b>This page cannot be shown yet.</b></p><pre style="white-space:pre-wrap;font:inherit">${e.message.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)}</pre>`, 'text/html'); }
    }
    if (area === 'offer' && req.method === 'PUT' && !act) { const value = await body(req); if (value.id !== id) return send(400, { error: 'The short name cannot be changed here. Make a copy instead.' }); if (searchParams.has('new') && store.exists(id)) return send(409, { error: 'There is already a check with this short name.' }); return send(200, { offer: store.save(value) }); }
    if (area === 'offer' && req.method === 'DELETE' && !act) { store.remove(id); return send(200, {}); }
    if (area === 'offer' && req.method === 'POST' && act === 'page') {
      const offer = store.offer(id), brand = offer && store.brands()[offer.brand];
      if (!offer) return send(404, { error: 'There is no such check.' });
      const { wrong, open } = inspect(offer, brand);
      if (wrong.length || open.length) return send(409, { error: [...wrong, ...open].join('\n') });
      return send(200, { file: store.savePage(id, build(offer, brand, { live: true })) });
    }
    if (pathname === '/brands' && req.method === 'PUT') { store.saveBrands(await body(req)); return send(200, { brands: store.brands() }); }
    send(404, { error: 'Not found.' });
  } catch (e) { send(400, { error: e.message }); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(store.ROOT, 'server.mjs')) {
  const server = http.createServer(handle);
  server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `\nThe app is already running. Open http://localhost:${PORT} in your browser.\n` : e.message); process.exit(1); });
  server.listen(PORT, '127.0.0.1', () => console.log(`\n  The app is running.\n\n  Open this address in your browser:   http://localhost:${PORT}\n\n  Leave this window open while you work. To stop the app, close it.\n`));
}
