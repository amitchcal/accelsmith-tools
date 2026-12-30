// Pictures: sizes for the web, the share picture, the name panel, the favicon. No outside service, no made-up faces.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import fontkit from '@pdf-lib/fontkit';
import { ASSETS } from '../config.mjs';
import { FONT_PAIRS, coloursOf, motif } from '../look.mjs';

const fonts = new Map();
const font = (n) => { if (!fonts.has(n)) fonts.set(n, fontkit.create(fs.readFileSync(path.join(ASSETS, 'fonts/art', `${n}.ttf`)))); return fonts.get(n); };

/** Text drawn as shapes, so that the picture looks the same on every computer. Returns { svg, width, missing }. */
export function drawn(text, fontName, size, x, y, fill, track = 0) {
  const f = font(fontName), k = size / f.unitsPerEm, run = f.layout(text); let at = 0, s = '', missing = false;
  run.glyphs.forEach((g, i) => { if (g.id === 0) missing = true; s += `<path transform="translate(${(x + at * k).toFixed(2)} ${y}) scale(${k.toFixed(5)} ${(-k).toFixed(5)})" d="${g.path.toSVG()}"/>`; at += run.positions[i].xAdvance + track * f.unitsPerEm; });
  return { svg: `<g fill="${fill}">${s}</g>`, width: at * k, missing };
}
export function fitLines(text, fontName, size, width, max = 3) {
  for (let s = size; s > 18; s -= 2) {
    const lines = []; let cur = '';
    for (const w of text.split(' ')) { const n = cur ? `${cur} ${w}` : w; if (cur && drawn(n, fontName, s, 0, 0, '').width > width) { lines.push(cur); cur = w; } else cur = n; }
    lines.push(cur);
    if (lines.length <= max && lines.every((l) => drawn(l, fontName, s, 0, 0, '').width <= width)) return { size: s, lines };
  }
  return { size: 18, lines: [text] };
}
const svg = (w, h, inner) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inner}</svg>`);

export async function sharePicture(look, name, line) {
  const c = coloursOf(look), f = FONT_PAIRS[look.font_pair].art, a = fitLines(name, f, 84, 620), b = fitLines(line, f, 36, 620, 3);
  const top = 315 - ((a.lines.length * a.size * 1.08 + 28 + b.lines.length * b.size * 1.3) / 2);
  let s = `<rect width="1200" height="630" fill="${c.bg}"/><g transform="translate(780 0)"><svg width="420" height="630" viewBox="0 0 640 960" preserveAspectRatio="xMidYMid slice">${motif(look.motif, c, 640, 960).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg></g>`;
  a.lines.forEach((l, i) => { s += drawn(l, f, a.size, 80, top + a.size * (0.85 + i * 1.08), c.ink).svg; });
  const y = top + a.lines.length * a.size * 1.08 + 28;
  b.lines.forEach((l, i) => { s += drawn(l, f, b.size, 80, y + b.size * (0.8 + i * 1.3), c.main).svg; });
  return sharp(svg(1200, 630, s)).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
}
export async function namePicture(look, name) {
  const c = coloursOf(look), f = FONT_PAIRS[look.font_pair].art, a = fitLines(name, f, 96, 520, 3), h = Math.round(a.lines.length * a.size * 1.1 + 80);
  return sharp(svg(600, h, `<rect width="600" height="${h}" fill="${c.bg}"/>${a.lines.map((l, i) => drawn(l, f, a.size, 40, 40 + a.size * (0.85 + i * 1.1), c.main).svg).join('')}`)).png().toBuffer();
}
export function favicon(look, name) {
  const c = coloursOf(look), f = FONT_PAIRS[look.font_pair].art, ch = [...name.trim()][0]?.toUpperCase() || 'A', g = drawn(ch, f, 46, 0, 0, c.onMain);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${c.main}"/><g transform="translate(${((64 - g.width) / 2).toFixed(1)} 48)">${g.svg}</g></svg>`;
}
export const touchIcon = (look, name) => sharp(Buffer.from(favicon(look, name).replace('rx="12"', 'rx="0"')), { density: 400 }).resize(180, 180).png().toBuffer();

/** Cuts one picture to the sizes the site needs. Every file stays under 200 KB. */
export async function webPicture(bytes, base) {
  const img = sharp(bytes, { failOn: 'none' }).rotate(), meta = await img.metadata(), turned = (meta.orientation || 1) >= 5;
  const w0 = turned ? meta.height : meta.width, h0 = turned ? meta.width : meta.height, files = {}, sizes = [];
  for (const w of [480, 960, 1600].filter((x, i) => i === 0 || x <= w0 * 1.05)) {
    const width = Math.min(w, w0);
    for (const type of ['webp', 'jpg']) {
      let q = 80, out;
      do { const s = sharp(bytes, { failOn: 'none' }).rotate().resize({ width }); out = await (type === 'webp' ? s.webp({ quality: q }) : s.flatten({ background: '#ffffff' }).jpeg({ quality: q, mozjpeg: true })).toBuffer(); q -= 10; } while (out.length > 200 * 1024 && q >= 30);
      if (out.length > 200 * 1024) { const s = sharp(bytes, { failOn: 'none' }).rotate().resize({ width: Math.round(width * 0.7) }); out = await (type === 'webp' ? s.webp({ quality: 40 }) : s.jpeg({ quality: 40, mozjpeg: true })).toBuffer(); }
      files[`${base}-${w}.${type}`] = out;
    }
    sizes.push(w); if (width < w) break;
  }
  return { files, sizes, base, width: w0, height: h0 };
}
/** The strongest colours of a logo, without white, black and grey. */
export async function logoColours(bytes) {
  try {
    const { data } = await sharp(bytes).resize(60, 60, { fit: 'inside' }).flatten({ background: '#ffffff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const bins = new Map();
    for (let i = 0; i < data.length; i += 3) { const [r, g, b] = [data[i], data[i + 1], data[i + 2]], mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx - mn < 40 || mn > 215) continue; const k = [r, g, b].map((x) => x >> 5).join(); const o = bins.get(k) || [0, 0, 0, 0]; bins.set(k, [o[0] + r, o[1] + g, o[2] + b, o[3] + 1]); }
    return [...bins.values()].sort((a, b) => b[3] - a[3]).slice(0, 4).map(([r, g, b, n]) => `#${[r, g, b].map((x) => Math.round(x / n).toString(16).padStart(2, '0')).join('')}`);
  } catch { return []; }
}
/** A logo that exists only on paper: cut off the margins and turn it straight by the angle the owner gives (WB-0501). */
export async function paperLogo(bytes, angle = 0) {
  const turned = await sharp(bytes, { failOn: 'none' }).rotate().rotate(Number(angle) || 0, { background: '#ffffff' }).toBuffer();
  try { return await sharp(turned).trim({ threshold: 28 }).extend({ top: 12, bottom: 12, left: 12, right: 12, background: '#ffffff' }).png().toBuffer(); } catch { return sharp(turned).png().toBuffer(); }
}
