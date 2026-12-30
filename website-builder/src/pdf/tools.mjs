// The PDF maker for the server: same code as in the client's browser, with the fonts and a canvas from this folder.
import fs from 'node:fs';
import path from 'node:path';
import * as PDFLib from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { ASSETS } from '../config.mjs';
import '../../public/answers-pdf.js';

export const { sha256, isEmpty, isAnswered, niceDate } = globalThis.AnswersPdf;
const f = (n) => fs.readFileSync(path.join(ASSETS, 'fonts', n));
export const pdfFonts = () => ({ regular: f('NotoSans_400Regular.ttf'), bold: f('NotoSans_700Bold.ttf') });

/** Letters the PDF font lacks (Bengali, Hindi ...) are drawn with the fonts of this computer and placed as pictures. */
export async function drawText(text, width, size) {
  let createCanvas;
  try { ({ createCanvas } = await import('@napi-rs/canvas')); } catch { return []; }
  const scale = 3, font = `${size * scale}px "Noto Sans Bengali", "Nirmala UI", "Noto Sans Devanagari", "Noto Sans", sans-serif`;
  const probe = createCanvas(10, 10).getContext('2d');
  probe.font = font;
  const lines = [];
  let cur = '';
  for (const w of text.split(/\s+/)) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && probe.measureText(next).width > width * scale) { lines.push(cur); cur = w; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines.map((l) => {
    const w = Math.ceil(Math.min(probe.measureText(l).width + 4, width * scale)), h = Math.ceil(size * 1.55 * scale);
    const c = createCanvas(w, h), x = c.getContext('2d');
    x.font = font; x.fillStyle = '#1c2126'; x.fillText(l, 0, size * 1.12 * scale);
    return { png: c.toBuffer('image/png'), w: w / scale, h: h / scale };
  });
}
const kit = (o) => ({ PDFLib, fontkit, fonts: pdfFonts(), drawText, ...o });
export const makeAnswersPdf = (o) => globalThis.AnswersPdf.make(kit(o));
export const pdfWriter = (o = {}) => globalThis.AnswersPdf.writer(kit(o));
