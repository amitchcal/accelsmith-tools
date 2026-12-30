// The practice client: an invented salon with faults put there on purpose. Used by "npm run practice" and by the tests.
import fs from 'node:fs';
import sharp from 'sharp';
import { BANK, composeForm } from '../src/bank.mjs';
import { makeAnswersPdf } from '../src/pdf/tools.mjs';
import { motif, palette, COLOUR_SETS } from '../src/look.mjs';

export const answers = () => structuredClone(BANK.practice.client_answers);
export const reply = (n) => fs.readFileSync(new URL(`practice/${n}`, import.meta.url), 'utf8');
export const practicePdf = async () => (await makeAnswersPdf({ answers: answers(), form: composeForm('SAL'), owner: 'AccelSmith' })).pdf;
/** Drawn stand-ins, so that no photograph of a real person or place is needed. */
export async function pictures() {
  const c = palette(COLOUR_SETS.leaf), d = palette(COLOUR_SETS.brick), out = [], draw = (kind, col, w, h) => sharp(Buffer.from(motif(kind, col, w, h))).resize(w, h).jpeg({ quality: 88 }).toBuffer();
  for (const [i, k] of ['petal', 'braid', 'weave', 'plate', 'path', 'measure'].entries()) out.push({ name: `salon-${i + 1}.jpg`, bytes: await draw(k, i % 2 ? d : c, i ? 1600 : 1400, i ? 1200 : 1750), shows: `Drawn stand-in for a photograph of the salon (${i + 1})`, who: 'nobody', permission: 'yes' });
  out.push({ name: 'rukmini.jpg', bytes: await draw('petal', d, 1000, 1250), shows: 'Drawn stand-in for a photograph of Rukmini Example', who: 'Rukmini Example', permission: 'yes' });
  return out;
}
