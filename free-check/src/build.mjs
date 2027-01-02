// Puts one check into one file: no server, no outside parts, ready for any website.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspect } from './check.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (name) => fs.readFileSync(path.join(here, name), 'utf8');
const font = (name) => fs.readFileSync(path.join(here, '../assets/fonts', name)).toString('base64');
const html = (s) => String(s || '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');

const channel = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const light = (hex) => { const n = parseInt(hex.slice(1), 16); return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255); };
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const COLOURS = ['ground', 'onGround', 'accent', 'onAccent', 'paper', 'ink'];

/** Colours of the page. Where the accent would disappear, the text colour takes its place. */
export function colours(given) {
  const c = {};
  for (const k of COLOURS) { if (!/^#[0-9a-f]{6}$/i.test((given || {})[k] || '')) throw new Error(`Colour "${k}" must look like #14282b.`); c[k] = given[k]; }
  c.mark = contrast(c.accent, c.paper) >= 3 ? c.accent : c.ink;
  const good = contrast(c.accent, c.ground) >= 3;
  c.accentOnGround = good ? c.accent : c.onGround;
  c.onAccentOnGround = good ? c.onAccent : c.ground;
  return c;
}

export function build(offer, brand, { live = false } = {}) {
  const state = inspect(offer, brand);
  if (state.wrong.length) throw new Error(state.wrong.join('\n'));
  if (live && state.open.length) throw new Error(state.open.join('\n'));
  const c = colours(brand.colours);
  const { launch, fit, market, ...shown } = offer; // posts, notes and plans stay with the owner
  const { colours: _, ...sender } = brand;
  const rules = read('check.mjs').replace(/^export /gm, '');
  const ui = { ...JSON.parse(read('words.json')), ...(offer.words || {}) };
  return `<!doctype html>
<html lang="${html(offer.lang || 'en')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; img-src https://*.goatcounter.com; form-action https:; base-uri 'none'">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${html(offer.title)}</title>
<meta name="description" content="${html(offer.lead)}">
<meta property="og:title" content="${html(offer.title)}">
<meta property="og:description" content="${html(offer.lead)}">
<meta property="og:type" content="website">
<meta name="theme-color" content="${c.ground}">${live ? '' : '\n<meta name="robots" content="noindex,nofollow">'}
<style>
@font-face{font-family:"Figtree";src:url(data:font/woff2;base64,${font('figtree-latin.woff2')}) format("woff2");font-weight:300 900;font-display:swap;unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+2000-206F,U+20AC,U+2122,U+2212}
@font-face{font-family:"Figtree";src:url(data:font/woff2;base64,${font('figtree-latin-ext.woff2')}) format("woff2");font-weight:300 900;font-display:swap;unicode-range:U+0100-02BA,U+1E00-1E9F,U+20A0-20AB,U+20AD-20C0}
:root{${Object.entries(c).map(([k, v]) => `--${k}:${v}`).join(';')}}
${read('page.css')}</style>
</head>
<body>
${live ? '<header></header>' : '<header class="trial">Trial copy. Not for publishing yet.</header>'}
<main><noscript><div class="work"><h1>${html(offer.title)}</h1><p>This check needs JavaScript. Please switch it on, or write to ${html(brand.email || brand.name)}.</p></div></noscript></main>
<footer></footer>
<script>
const OFFER = ${json(shown)};
const BRAND = ${json(sender)};
const UI = ${json(ui)};
const LIVE = ${live};
${rules}
${read('page.js')}</script>
</body>
</html>
`;
}
