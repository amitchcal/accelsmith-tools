// Starts the app. Run it with "npm.cmd start" or a double-click on start.bat.
import { HOST, PORT, PUBLIC_URL } from './src/config.mjs';
import { esc, hasPasscode, html, json, Router, send, serve, setupCode, signedIn } from './src/http.mjs';
import { page } from './src/views/ui.mjs';
import { homeRoutes, signInPage } from './src/routes/home.mjs';
import { base, publicRoutes } from './src/routes/public.mjs';
import { stepsOneToThree } from './src/routes/steps-1-3.mjs';
import { stepsFourToFive } from './src/routes/steps-4-5.mjs';
import { stepsSixToEight } from './src/routes/steps-6-8.mjs';
import { find } from './src/routes/kit.mjs';
import { redirect, Fault } from './src/http.mjs';

const r = new Router();
publicRoutes(r); homeRoutes(r);
const show = { ...stepsOneToThree(r), ...stepsFourToFive(r), ...stepsSixToEight(r) };
r.on('GET', '/p/:id', false, ({ res, params }) => { const p = find(params.id); redirect(res, `/p/${p.id}/s/${p.data.step}`); });
r.on('GET', '/p/:id/s/:n', false, (ctx) => { const p = find(ctx.params.id), n = Number(ctx.params.n); if (!show[n]) throw new Fault('There are eight steps.', 404); page(ctx.res, { ...show[n](p, ctx), p, step: n }); });

function onFault(req, res, e) {
  const status = e.status || (e.todo ? 400 : 500), said = e.status || e.todo ? e.message : 'This did not work, because of a fault in the app. Your data has not been changed.';
  if (/json/.test(req.headers.accept || '') || /json|pdf/.test(req.headers['content-type'] || '')) return json(res, status, { error: said, message: said });
  const mine = hasPasscode() && signedIn(req) && !/^\/[fvr]\//.test(req.url);
  if (!mine) return send(res, status, `<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${status === 404 ? 'Not found' : 'Please check'}</title><link rel="stylesheet" href="/public/app.css"></head><body><main class="one"><h1>${status === 404 ? 'Nothing is here' : 'Please check'}</h1><p class="lead">${esc(said)}</p>${/^\/(login|start)/.test(req.url) ? '<p><a class="btn" href="/login">Try again</a></p>' : ''}</main></body></html>`);
  page(res, { title: 'Please check', main: html`<h1>${status === 404 ? 'Nothing is here' : 'Please check'}</h1><p class="lead">${said}</p><p><a class="btn" href="/">To the list of clients</a></p>` }, status);
}
export const server = serve(r, { onFault, signIn: (req, res, url) => signInPage({ req, res, url }) });
server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `\nThe app is already running, or another program uses number ${PORT}. Open http://localhost:${PORT} in your browser.\n` : e.message); process.exit(1); });
server.listen(PORT, HOST, () => {
  console.log(`\n  The app is running.\n\n  Open this address in your browser:   http://localhost:${PORT}\n${HOST === '0.0.0.0' && !PUBLIC_URL ? `  On your phone, in the same Wi-Fi:     ${base()}\n` : ''}${PUBLIC_URL ? `  Public address:                       ${PUBLIC_URL}\n` : ''}${hasPasscode() ? '' : `\n  First start. Your setup code is:      ${setupCode()}\n`}\n  Leave this window open while you work. To stop the app, close it or press Ctrl and C.\n`);
});
