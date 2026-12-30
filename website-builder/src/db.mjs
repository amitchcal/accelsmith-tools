// The database: one SQLite file inside the data folder. Node brings SQLite with it, so nothing has to be installed.
import path from 'node:path';
import fs from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { DATA, DEFAULTS, ensureData } from './config.mjs';

// Node prints a notice that its built-in SQLite is still marked experimental in some versions. It would only confuse here.
const warn = process.emitWarning;
process.emitWarning = (w, ...a) => (String(w).includes('SQLite') ? undefined : warn.call(process, w, ...a));
const { DatabaseSync } = await import('node:sqlite');
process.emitWarning = warn;

ensureData();
export const db = new DatabaseSync(path.join(DATA, 'site-builder.db'));
db.exec(`
  PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS project (id TEXT PRIMARY KEY, key TEXT UNIQUE NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS record (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, version INTEGER NOT NULL, at TEXT NOT NULL, data TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS record_kind ON record(project_id, kind, version);
  CREATE TABLE IF NOT EXISTS file (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, name TEXT NOT NULL, sha TEXT NOT NULL, size INTEGER NOT NULL, at TEXT NOT NULL, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS setting (name TEXT PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS session (hash TEXT PRIMARY KEY, until TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS attempt (address TEXT PRIMARY KEY, count INTEGER NOT NULL, until TEXT);
  CREATE TABLE IF NOT EXISTS note (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, text TEXT NOT NULL);
`);

export const now = () => new Date().toISOString();
export const secret = () => randomBytes(24).toString('hex'); // 48 characters
export const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const parse = (r) => (r ? { ...r, data: JSON.parse(r.data) } : null);

/* ---------- settings ---------- */
export function setting(name) {
  const r = db.prepare('SELECT data FROM setting WHERE name=?').get(name);
  const v = r ? JSON.parse(r.data) : undefined;
  if (name === 'ai') return { ...DEFAULTS.ai, ...(v || {}) };
  return v === undefined ? DEFAULTS[name] : v;
}
export function setSetting(name, value) {
  db.prepare('INSERT INTO setting(name,data) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET data=excluded.data').run(name, JSON.stringify(value));
}

/* ---------- projects ---------- */
export const slug = (s) => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'client';

export function createProject(data) {
  let key = slug(data.client), n = 1;
  while (db.prepare('SELECT 1 FROM project WHERE key=?').get(key)) key = `${slug(data.client)}-${++n}`;
  const id = randomBytes(6).toString('hex');
  const full = { step: 1, done: {}, stale: {}, current: {}, hands: {}, form_secret: secret(), form_on: true, preview_secret: secret(), preview_on: true, ...data };
  db.prepare('INSERT INTO project VALUES(?,?,?,?,?)').run(id, key, JSON.stringify(full), now(), now());
  return project(id);
}
export const project = (id) => parse(db.prepare('SELECT * FROM project WHERE id=?').get(id));
export const projects = () => db.prepare('SELECT * FROM project ORDER BY updated_at DESC').all().map(parse);
export function saveProject(p) {
  db.prepare('UPDATE project SET data=?, updated_at=? WHERE id=?').run(JSON.stringify(p.data), now(), p.id);
  return p;
}
/** Read, change, write in one go, so that two steps never overwrite each other. */
export function changeProject(id, fn) {
  const p = project(id);
  fn(p.data, p);
  return saveProject(p);
}
export function projectBySecret(kind, value) {
  if (!/^[0-9a-f]{48}$/.test(value || '')) return null;
  return projects().find((p) => p.data[`${kind}_secret`] === value && p.data[`${kind}_on`]) || null;
}
export function deleteProject(id) {
  const p = project(id);
  if (!p) return;
  db.prepare('DELETE FROM project WHERE id=?').run(id);
  for (const d of ['files', 'builds']) fs.rmSync(path.join(DATA, d, id), { recursive: true, force: true });
  db.prepare('INSERT INTO note(at,text) VALUES(?,?)').run(now(), `All data of one client was deleted (project number ${id}).`);
}
export const notes = () => db.prepare('SELECT * FROM note ORDER BY id DESC LIMIT 20').all();

/* ---------- versions: facts, plan, content, build ... every save is a new version, and the owner can go back ---------- */
export function addVersion(projectId, kind, data) {
  const last = db.prepare('SELECT MAX(version) v FROM record WHERE project_id=? AND kind=?').get(projectId, kind).v || 0;
  db.prepare('INSERT INTO record(project_id,kind,version,at,data) VALUES(?,?,?,?,?)').run(projectId, kind, last + 1, now(), JSON.stringify(data));
  changeProject(projectId, (d) => { d.current[kind] = last + 1; });
  return last + 1;
}
export function version(projectId, kind, v) {
  const n = v ?? project(projectId)?.data.current[kind];
  if (!n) return null;
  return parse(db.prepare('SELECT * FROM record WHERE project_id=? AND kind=? AND version=?').get(projectId, kind, n));
}
export const versions = (projectId, kind) => db.prepare('SELECT * FROM record WHERE project_id=? AND kind=? ORDER BY version').all(projectId, kind).map(parse);
export function goBack(projectId, kind, v) {
  if (!version(projectId, kind, v)) throw new Error('That version does not exist.');
  changeProject(projectId, (d) => { d.current[kind] = v; });
}
/** Lists such as review points, approvals and audits: one row each, changed in place. */
export function addRow(projectId, kind, data) {
  const last = db.prepare('SELECT MAX(version) v FROM record WHERE project_id=? AND kind=?').get(projectId, kind).v || 0;
  const r = db.prepare('INSERT INTO record(project_id,kind,version,at,data) VALUES(?,?,?,?,?)').run(projectId, kind, last + 1, now(), JSON.stringify(data));
  db.prepare('UPDATE project SET updated_at=? WHERE id=?').run(now(), projectId);
  return Number(r.lastInsertRowid);
}
export const rows = versions;
export const row = (projectId, id) => parse(db.prepare('SELECT * FROM record WHERE project_id=? AND id=?').get(projectId, id));
export function saveRow(projectId, id, data) {
  db.prepare('UPDATE record SET data=? WHERE project_id=? AND id=?').run(JSON.stringify(data), projectId, id);
}

/* ---------- files ---------- */
export function addFile(projectId, kind, name, bytes, data = {}) {
  const id = randomBytes(8).toString('hex');
  const clean = String(name).replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(-120) || 'file';
  const dir = path.join(DATA, 'files', projectId);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, id), bytes);
  db.prepare('INSERT INTO file VALUES(?,?,?,?,?,?,?,?)').run(id, projectId, kind, clean, sha256(bytes), bytes.length, now(), JSON.stringify(data));
  return id;
}
export const files = (projectId, kind) => db.prepare(`SELECT * FROM file WHERE project_id=? ${kind ? 'AND kind=?' : ''} ORDER BY at`).all(...(kind ? [projectId, kind] : [projectId])).map(parse);
export const file = (projectId, id) => parse(db.prepare('SELECT * FROM file WHERE project_id=? AND id=?').get(projectId, id));
export const fileBytes = (f) => fs.readFileSync(path.join(DATA, 'files', f.project_id, f.id));
export function saveFile(f) { db.prepare('UPDATE file SET data=? WHERE id=?').run(JSON.stringify(f.data), f.id); }
export function removeFile(projectId, id) {
  const f = file(projectId, id);
  if (!f) return;
  fs.rmSync(path.join(DATA, 'files', projectId, id), { force: true });
  db.prepare('DELETE FROM file WHERE id=?').run(id);
}
