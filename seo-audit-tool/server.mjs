// Starts the app. Run it with "npm.cmd start" or a double-click on start.bat.
import fs from 'node:fs';
import path from 'node:path';
import { ASSETS, HOST, PORT, PUBLIC_URL, ROOT } from './src/config.mjs';
import { esc, Fault, hasPasscode, html, json, redirect, Router, send, serve, setupCode, signedIn, TYPES, typeOf } from './src/http.mjs';
import { cleanUp } from './src/db.mjs';
import { page } from './src/views/ui.mjs';
import { homeRoutes, signInPage } from './src/routes/home.mjs';
import { stepRoutes } from './src/routes/steps.mjs';
import { linkRoutes } from './src/routes/link.mjs';
import { base } from './src/routes/kit.mjs';
import { resume } from './src/work.mjs';

const r = new Router(), shared = (dir, prefix, cache) => r.on('GET', `${prefix}/:name`, true, ({ res, params }) => { const f = path.join(dir, params.name); if (path.dirname(f) !== dir || !fs.existsSync(f) || !fs.statSync(f).isFile()) throw new Fault('There is nothing at this address.', 404); send(res, 200, fs.readFileSync(f), { 'Content-Type': typeOf(f), 'Cache-Control': cache }); });
shared(path.join(ROOT, 'public'), '/public', 'no-cache'); shared(path.join(ASSETS, 'fonts'), '/assets/fonts', 'public, max-age=86400');
r.on('GET', '/favicon.ico', true, ({ res }) => redirect(res, '/public/icon.svg')); r.on('GET', '/robots.txt', true, ({ res }) => send(res, 200, 'User-agent: *\nDisallow: /\n', { 'Content-Type': TYPES.txt }));
linkRoutes(r); homeRoutes(r); stepRoutes(r);

function onFault(req, res, e) {
  const status = e.status || 500, said = e.status ? e.message : 'This did not work, because of a fault in the app. Your data has not been changed.'; if (/json/.test(req.headers.accept || '') || req.url.startsWith('/api/')) return json(res, status, { error: said, message: said });
  if (!(hasPasscode() && signedIn(req) && !req.url.startsWith('/r/'))) return send(res, status, `<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${status === 404 ? 'Not found' : 'Please check'}</title><link rel="stylesheet" href="/public/app.css"></head><body><main><h1>${status === 404 ? 'Nothing is here' : 'Please check'}</h1><p class="lead">${esc(said)}</p>${/^\/(login|start)/.test(req.url) ? '<p><a class="btn" href="/login">Try again</a></p>' : ''}</main></body></html>`);
  page(res, { title: 'Please check', status, main: html`<h1>${status === 404 ? 'Nothing is here' : 'Please check'}</h1><p class="lead">${said}</p><p><a class="btn" href="/">To the list of sites</a></p>` });
}
export const server = serve(r, { onFault, signIn: (req, res, url) => (/json/.test(req.headers.accept || '') ? json(res, 401, { error: 'Please sign in.' }) : signInPage({ req, res, url })) });
server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `\nThe app is already running, or another program uses number ${PORT}. Open http://localhost:${PORT} in your browser.\n` : e.message); process.exit(1); });
server.listen(PORT, HOST, () => {
  console.log(`\n  The app is running.\n\n  Open this address in your browser:   http://localhost:${PORT}\n${HOST === '0.0.0.0' && !PUBLIC_URL ? `  On your phone, in the same Wi-Fi:     ${base()}\n` : ''}${PUBLIC_URL ? `  Public address:                       ${PUBLIC_URL}\n` : ''}${hasPasscode() ? '' : `\n  First start. Your setup code is:      ${setupCode()}\n`}\n  Leave this window open while you work. To stop the app, close it or press Ctrl and C.\n`);
  cleanUp(); setInterval(cleanUp, 24 * 3600e3).unref(); resume();
});
