// The page around the client's form: online with links to the parts, or as one file with everything inside.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, ASSETS } from '../config.mjs';
import { esc } from '../http.mjs';

const LIBS = { pdflib: path.join(ROOT, 'node_modules/pdf-lib/dist/pdf-lib.min.js'), fontkit: path.join(ROOT, 'node_modules/@pdf-lib/fontkit/dist/fontkit.umd.min.js') };
export const libFile = (n) => fs.readFileSync(LIBS[n]);
const safeJson = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');
const script = (s) => s.toString('utf8').replace(/<\/script/gi, '<\\/script').replace(/\/\/# sourceMappingURL.*$/m, '');

export function formPage(cfg, { oneFile = false } = {}) {
  const pub = (n) => fs.readFileSync(path.join(ROOT, 'public', n));
  const b64 = (n) => fs.readFileSync(path.join(ASSETS, 'fonts', n)).toString('base64');
  const style = oneFile ? `<style>${pub('form.css')}</style>` : '<link rel="stylesheet" href="/public/form.css">';
  const scripts = oneFile
    ? [libFile('pdflib'), libFile('fontkit'), pub('answers-pdf.js'), pub('form.js')].map((s) => `<script>${script(s)}</script>`).join('\n')
    : ['/lib/pdflib.js', '/lib/fontkit.js', '/public/answers-pdf.js', '/public/form.js'].map((s) => `<script src="${s}" defer></script>`).join('\n');
  return `<!doctype html>
<html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>${esc(cfg.client)}: questions for your website</title>${style}</head>
<body><header class="top"><div class="wrap"><b>${esc(cfg.owner)}</b><span>Questions for the website of ${esc(cfg.client)}</span></div></header>
<main class="wrap" id="form"><noscript><p>This form needs a browser with scripts switched on. Please open it in Chrome, Edge or Safari.</p></noscript></main>
<script type="application/json" id="form-data">${safeJson(cfg)}</script>
${oneFile ? `<script type="text/plain" id="font-regular">${b64('NotoSans_400Regular.ttf')}</script><script type="text/plain" id="font-bold">${b64('NotoSans_700Bold.ttf')}</script>` : ''}
${scripts}
</body></html>`;
}
