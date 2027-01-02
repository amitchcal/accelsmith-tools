// Where the content lives. The nine ready checks come with the app; everything you change is kept in data/, which Git leaves out.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.FREE_CHECK_DATA || path.join(ROOT, 'data');
const ready = path.join(ROOT, 'offers'), own = path.join(DATA, 'offers'), gone = path.join(DATA, 'removed');
export const pages = path.join(DATA, 'pages');
export const okId = (id) => /^[a-z0-9][a-z0-9-]{1,48}$/.test(id);

const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
// Written beside the old file first, so a power cut never leaves half a file.
const write = (file, value) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(`${file}.new`, `${JSON.stringify(value, null, 2)}\n`); fs.renameSync(`${file}.new`, file); };
const names = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter(okId) : []);
const need = (id) => { if (!okId(id)) throw new Error('The short name may only hold small letters, digits and hyphens.'); };
const hidden = () => { const f = path.join(DATA, 'hidden.json'); return fs.existsSync(f) ? read(f) : []; };

export const offers = () => [...new Set([...names(ready).filter((id) => !hidden().includes(id)), ...names(own)])].sort().map(offer).filter(Boolean);
export function offer(id) { need(id); for (const dir of [own, ready]) { const f = path.join(dir, `${id}.json`); if (fs.existsSync(f)) return read(f); } return null; }
export const exists = (id) => Boolean(offer(id));
export function save(value) { need(value.id); write(path.join(own, `${value.id}.json`), value); return value; }
/** Taken off the list, never deleted: the file moves to data/removed. */
export function remove(id) {
  need(id);
  const f = path.join(own, `${id}.json`);
  if (fs.existsSync(f)) { fs.mkdirSync(gone, { recursive: true }); fs.renameSync(f, path.join(gone, `${id}-${Date.now()}.json`)); }
  if (names(ready).includes(id)) write(path.join(DATA, 'hidden.json'), [...new Set([...hidden(), id])]);
}
/** Your own business details win over the ones that come with the app. */
export function brands() { const f = path.join(DATA, 'brands.json'); const own = fs.existsSync(f) ? read(f) : {}; const base = read(path.join(ROOT, 'brands.json')); return Object.fromEntries([...new Set([...Object.keys(base), ...Object.keys(own)])].map((k) => [k, { ...base[k], ...own[k] }])); }
export const saveBrands = (all) => { Object.keys(all).forEach(need); write(path.join(DATA, 'brands.json'), all); };
export function savePage(id, text) { need(id); const f = path.join(pages, id, 'index.html'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); return f; }
