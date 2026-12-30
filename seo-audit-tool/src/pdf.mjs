// Writes the PDF of a report or a brief: linked contents, bookmarks, a way back to the contents in every part, page numbers.
import fs from 'node:fs';
import path from 'node:path';
import * as P from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { ASSETS } from './config.mjs';

const A4 = [595.28, 841.89], M = 54, W = A4[0] - 2 * M, font = (n) => fs.readFileSync(path.join(ASSETS, 'fonts', n));
const colour = (h) => P.rgb(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));

/** Letters the PDF font lacks (Bengali, Hindi ...) are drawn with the fonts of this computer and placed as pictures. */
async function drawn(text, width, size, bold) {
  let make; try { ({ createCanvas: make } = await import('@napi-rs/canvas')); } catch { return []; } const k = 3, f = `${bold ? 'bold ' : ''}${size * k}px "Noto Sans Bengali", "Nirmala UI", "Noto Sans Devanagari", "Noto Sans", sans-serif`, probe = make(10, 10).getContext('2d'); probe.font = f; const lines = []; let cur = '';
  for (const w of text.split(/\s+/)) { const next = cur ? `${cur} ${w}` : w; if (cur && probe.measureText(next).width > width * k) { lines.push(cur); cur = w; } else cur = next; } if (cur) lines.push(cur);
  return lines.map((l) => { const w = Math.ceil(Math.min(probe.measureText(l).width + 4, width * k)), h = Math.ceil(size * 1.5 * k), c = make(w, h), x = c.getContext('2d'); x.font = f; x.fillStyle = '#16211f'; x.fillText(l, 0, size * 1.1 * k); return { png: c.toBuffer('image/png'), w: w / k, h: h / k }; });
}
/**
 * doc = { title, sub, accent, logo (png or jpg bytes), foot, sections: [{ title, blocks }] }
 * blocks: { h } heading, { p, soft, bold } paragraph, { li: [..] } list, { rows: [[k, v]..] } two columns, { scores: [{name, now, before}] }
 */
export async function makePdf(doc) {
  const pdf = await P.PDFDocument.create(); pdf.registerFontkit(fontkit); const reg = await pdf.embedFont(font('NotoSans_400Regular.ttf'), { subset: true }), bold = await pdf.embedFont(font('NotoSans_700Bold.ttf'), { subset: true }), has = new Set(reg.getCharacterSet());
  const ink = colour('#16211f'), soft = colour('#55635f'), accent = colour(doc.accent || '#0b5d4e'), line = colour('#c6d0cc'); let page, y; const pages = [], jumps = [];
  const fresh = () => { page = pdf.addPage(A4); pages.push(page); y = A4[1] - M; }, room = (h) => { if (y - h < M + 14) fresh(); }, clean = (t) => String(t ?? '').replace(/[\t\u00a0\u202f]/g, ' ').replace(/[\u200b\u2060\ufeff\u00ad]/g, '').replace(/→/g, has.has(0x2192) ? '→' : '>');
  const covered = (t) => [...t].every((c) => has.has(c.codePointAt(0)) || c === '\n'), known = (t) => [...t].map((c) => (has.has(c.codePointAt(0)) ? c : '?')).join('');
  const wrap = (t, f, size, width) => { const out = []; let cur = ''; for (let w of t.split(/\s+/).filter(Boolean)) { while (f.widthOfTextAtSize(w, size) > width) { let n = w.length; while (n > 1 && f.widthOfTextAtSize(w.slice(0, n), size) > width) n--; if (cur) { out.push(cur); cur = ''; } out.push(w.slice(0, n)); w = w.slice(n); } const next = cur ? `${cur} ${w}` : w; if (f.widthOfTextAtSize(next, size) > width) { out.push(cur); cur = w; } else cur = next; } if (cur) out.push(cur); return out; };
  async function text(t, { size = 10.5, b = false, x = 0, width = W - x, col = ink, after = 5, lead = 1.45 } = {}) {
    const f = b ? bold : reg; for (const para of clean(t).split('\n').filter((q) => q.trim())) {
      if (!covered(para)) { const pics = await drawn(para, width, size, b); if (pics.length) { for (const q of pics) { room(q.h); page.drawImage(await pdf.embedPng(q.png), { x: M + x, y: y - q.h, width: q.w, height: q.h }); y -= q.h; } continue; } }
      for (const l of wrap(known(para), f, size, width)) { room(size * lead); page.drawText(l, { x: M + x, y: y - size, size, font: f, color: col }); y -= size * lead; }
    } y -= after;
  }
  const link = (pg, box, to) => { const a = pdf.context.register(pdf.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: box, Border: [0, 0, 0], Dest: [to.page.ref, P.PDFName.of('XYZ'), null, to.y, null] })), l = pg.node.lookupMaybe(P.PDFName.of('Annots'), P.PDFArray); if (l) l.push(a); else pg.node.set(P.PDFName.of('Annots'), pdf.context.obj([a])); };
  /* first page: who made it, what it is, contents */
  fresh(); if (doc.logo) { try { const im = doc.logo[0] === 0x89 ? await pdf.embedPng(doc.logo) : await pdf.embedJpg(doc.logo), k = Math.min(150 / im.width, 46 / im.height, 1); page.drawImage(im, { x: M, y: y - im.height * k, width: im.width * k, height: im.height * k }); y -= im.height * k + 18; } catch { /* a logo that cannot be read is left out */ } }
  await text(doc.title, { b: true, size: 23, after: 4, lead: 1.25 }); for (const s of [].concat(doc.sub || [])) await text(s, { col: soft, after: 1 }); y -= 12; page.drawLine({ start: { x: M, y }, end: { x: A4[0] - M, y }, thickness: 2, color: accent }); y -= 20;
  const contents = { page, y: y + 8 }; await text('Contents', { b: true, size: 14, after: 6 }); for (const [i, s] of doc.sections.entries()) { room(22); jumps.push({ page, y, i }); page.drawText(known(clean(`${i + 1}.`)), { x: M, y: y - 11, size: 11, font: bold, color: accent }); page.drawText(wrap(known(clean(s.title)), reg, 11, W - 70)[0] || '', { x: M + 26, y: y - 11, size: 11, font: reg, color: accent }); y -= 21; }
  /* the parts, each on a new page */
  const places = []; for (const [i, s] of doc.sections.entries()) {
    fresh(); places.push({ page, y: A4[1] }); page.drawText('↑ Back to the contents'.replace('↑', has.has(0x2191) ? '↑' : '<'), { x: A4[0] - M - 116, y: A4[1] - 36, size: 9, font: reg, color: accent }); link(page, [A4[0] - M - 120, A4[1] - 42, A4[0] - M, A4[1] - 24], contents); await text(`${i + 1}. ${s.title}`, { b: true, size: 17, after: 9, lead: 1.3 });
    for (const b of s.blocks) {
      if (b.h) { y -= 6; room(56); await text(b.h, { b: true, size: 12, after: 3 }); } else if (b.p) await text(b.p, { b: !!b.bold, col: b.soft ? soft : ink, after: b.close ? 1 : 6 });
      else if (b.li) { for (const t of b.li) { room(18); page.drawRectangle({ x: M + 2, y: y - 8.5, width: 4, height: 4, color: accent }); await text(t, { x: 16, after: 3 }); } y -= 5; } else if (b.rows) { for (const [k, v] of b.rows) { const at = y; room(20); const top = y, pg = page; void at; await text(k, { b: true, width: 150, after: 0, size: 10 }); const low = page === pg ? y : null; if (page === pg) y = top; await text(v, { x: 165, after: 0, size: 10 }); if (low != null && page === pg) y = Math.min(y, low); y -= 5; page.drawLine({ start: { x: M, y: y + 1 }, end: { x: A4[0] - M, y: y + 1 }, thickness: 0.5, color: line }); y -= 4; } y -= 5; } else if (b.scores) for (const q of b.scores) {
        room(48); page.drawText(known(q.name), { x: M, y: y - 11, size: 10.5, font: bold, color: ink }); page.drawText(q.now == null ? 'not judged' : q.now.toFixed(1), { x: M, y: y - 32, size: q.now == null ? 11 : 17, font: bold, color: accent });
        const x0 = M + 150, w = W - 150, base = y - 26; page.drawLine({ start: { x: x0, y: base }, end: { x: x0 + w, y: base }, thickness: 1, color: ink }); for (let i2 = 0; i2 <= 20; i2++) page.drawLine({ start: { x: x0 + (w * i2) / 20, y: base }, end: { x: x0 + (w * i2) / 20, y: base + (i2 % 2 ? 3 : 6) }, thickness: 0.6, color: soft }); if (q.now != null) page.drawRectangle({ x: x0, y: base - 7, width: (w * q.now) / 100, height: 6, color: accent }); page.drawLine({ start: { x: x0 + w * 0.9, y: base - 9 }, end: { x: x0 + w * 0.9, y: base + 9 }, thickness: 1.4, color: ink }); page.drawText('90', { x: x0 + w * 0.9 - 5, y: base + 11, size: 7.5, font: reg, color: soft });
        if (q.note) page.drawText(known(clean(q.note)).slice(0, 90), { x: x0, y: base - 18, size: 8.5, font: reg, color: soft }); y -= 54;
      }
    }
  }
  for (const j of jumps) link(j.page, [M, j.y - 16, A4[0] - M, j.y + 3], places[j.i]);
  pages.forEach((pg, i) => { pg.drawText(known(clean(`${doc.foot || doc.title}  |  page ${i + 1} of ${pages.length}`)).slice(0, 120), { x: M, y: 30, size: 8, font: reg, color: soft }); });
  /* bookmarks */
  const c = pdf.context, root = c.nextRef(), refs = [null, ...doc.sections].map(() => c.nextRef()), names = ['Contents', ...doc.sections.map((s) => s.title)], at = [contents, ...places]; refs.forEach((r, i) => c.assign(r, c.obj({ Title: P.PDFHexString.fromText(clean(names[i])), Parent: root, ...(i ? { Prev: refs[i - 1] } : {}), ...(i < refs.length - 1 ? { Next: refs[i + 1] } : {}), Dest: [at[i].page.ref, P.PDFName.of('XYZ'), null, at[i].y, null] }))); c.assign(root, c.obj({ Type: 'Outlines', First: refs[0], Last: refs.at(-1), Count: refs.length })); pdf.catalog.set(P.PDFName.of('Outlines'), root);
  pdf.setTitle(doc.title); pdf.setAuthor(doc.author || ''); pdf.setLanguage('en-IN'); return Buffer.from(await pdf.save());
}
