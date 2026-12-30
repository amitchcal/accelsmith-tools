// The database: one SQLite file inside the data folder. Node brings SQLite with it, so nothing has to be installed.
import path from 'node:path';
import fs from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash, randomBytes } from 'node:crypto';
import { DATA, DEFAULTS, ensureData } from './config.mjs';

// Node prints a notice that its built-in SQLite is still marked experimental in some versions. It would only confuse here.
const warn = process.emitWarning;
process.emitWarning = (w, ...a) => (String(w).includes('SQLite') ? undefined : warn.call(process, w, ...a));
const { DatabaseSync } = await import('node:sqlite');
process.emitWarning = warn;

ensureData();
export const db = new DatabaseSync(path.join(DATA, 'site-check.db'));
db.exec(`
  PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS site (id TEXT PRIMARY KEY, key TEXT UNIQUE NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS audit (run_id TEXT PRIMARY KEY, site_id TEXT NOT NULL REFERENCES site(id) ON DELETE CASCADE, request_id TEXT NOT NULL,
    state TEXT NOT NULL, at TEXT NOT NULL, n INTEGER NOT NULL, data TEXT NOT NULL);
  CREATE UNIQUE INDEX IF NOT EXISTS audit_request ON audit(request_id);
  CREATE TABLE IF NOT EXISTS page (run_id TEXT NOT NULL REFERENCES audit(run_id) ON DELETE CASCADE, path TEXT NOT NULL, n INTEGER NOT NULL, at TEXT NOT NULL, data BLOB NOT NULL, PRIMARY KEY(run_id, path));
  CREATE TABLE IF NOT EXISTS accepted (site_id TEXT NOT NULL REFERENCES site(id) ON DELETE CASCADE, finding TEXT NOT NULL, reason TEXT NOT NULL, kind TEXT NOT NULL, run_id TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY(site_id, finding));
  CREATE TABLE IF NOT EXISTS record (id INTEGER PRIMARY KEY AUTOINCREMENT, site_id TEXT NOT NULL REFERENCES site(id) ON DELETE CASCADE, run_id TEXT, kind TEXT NOT NULL, at TEXT NOT NULL, data TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS record_kind ON record(site_id, kind);
  CREATE TABLE IF NOT EXISTS file (id TEXT PRIMARY KEY, site_id TEXT NOT NULL REFERENCES site(id) ON DELETE CASCADE, run_id TEXT, kind TEXT NOT NULL, name TEXT NOT NULL, size INTEGER NOT NULL, at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS setting (name TEXT PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS session (hash TEXT PRIMARY KEY, until TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS attempt (address TEXT PRIMARY KEY, count INTEGER NOT NULL, until TEXT);
`);

export const now = () => new Date().toISOString();
export const secret = () => randomBytes(24).toString('hex'); // 48 characters
export const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const parse = (r) => (r ? { ...r, data: JSON.parse(r.data) } : null);

/* ---------- settings ---------- */
export function setting(name) {
  const r = db.prepare('SELECT data FROM setting WHERE name=?').get(name), v = r ? JSON.parse(r.data) : undefined;
  if (name === 'ai') return { ...DEFAULTS.ai, ...(v || {}) };
  return v === undefined ? DEFAULTS[name] : v;
}
export const setSetting = (name, value) => { db.prepare('INSERT INTO setting(name,data) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET data=excluded.data').run(name, JSON.stringify(value)); };

/* ---------- sites ---------- */
export const slug = (s) => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'site';
export function createSite(data, key = '') {
  const want = key || slug(data.name); let k = want, n = 1;
  if (!key) while (siteByKey(k)) k = `${want}-${++n}`;
  const id = randomBytes(6).toString('hex');
  db.prepare('INSERT INTO site VALUES(?,?,?,?,?)').run(id, k, JSON.stringify({ outcomes: {}, round: 0, ...data }), now(), now());
  return site(id);
}
export const site = (id) => parse(db.prepare('SELECT * FROM site WHERE id=?').get(id));
export const siteByKey = (key) => parse(db.prepare('SELECT * FROM site WHERE key=?').get(key));
export const sites = () => db.prepare('SELECT * FROM site ORDER BY updated_at DESC').all().map(parse);
/** Read, change, write in one go, so that two steps never overwrite each other. */
export function changeSite(id, fn) { const s = site(id); fn(s.data, s); db.prepare('UPDATE site SET data=?, updated_at=? WHERE id=?').run(JSON.stringify(s.data), now(), id); return s; }
export function deleteSite(id) {
  const spent = records(id, 'cost'), month = now().slice(0, 7), kept = setting('cost_of_deleted') || {};
  const inr = spent.filter((r) => r.at.slice(0, 7) === month).reduce((n, r) => n + (r.data.inr || 0), 0);
  if (inr) setSetting('cost_of_deleted', { month, inr: (kept.month === month ? kept.inr : 0) + inr }); // the monthly limit must not be reset by deleting a site
  db.prepare('DELETE FROM site WHERE id=?').run(id);
  fs.rmSync(path.join(DATA, 'files', id), { recursive: true, force: true });
}

/* ---------- audits ---------- */
export function createAudit(siteId, requestId, data) {
  const n = (db.prepare('SELECT MAX(n) n FROM audit WHERE site_id=?').get(siteId).n || 0) + 1, run = `run-${now().slice(0, 10).replace(/-/g, '')}-${randomBytes(4).toString('hex')}`;
  db.prepare('INSERT INTO audit VALUES(?,?,?,?,?,?,?)').run(run, siteId, requestId, 'queued', now(), n, JSON.stringify({ step: 2, done: { 1: true }, hand: {}, types: {}, reading: {}, ...data }));
  db.prepare('UPDATE site SET updated_at=? WHERE id=?').run(now(), siteId);
  return audit(run);
}
export const audit = (run) => parse(db.prepare('SELECT * FROM audit WHERE run_id=?').get(run));
export const auditByRequest = (id) => parse(db.prepare('SELECT * FROM audit WHERE request_id=?').get(id));
export const audits = (siteId) => db.prepare('SELECT * FROM audit WHERE site_id=? ORDER BY n').all(siteId).map(parse);
export const auditsIn = (...states) => db.prepare(`SELECT * FROM audit WHERE state IN (${states.map(() => '?').join(',')}) ORDER BY at`).all(...states).map(parse);
export function changeAudit(run, fn, state) { const a = audit(run); if (!a) return null; fn(a.data, a); db.prepare('UPDATE audit SET data=?, state=? WHERE run_id=?').run(JSON.stringify(a.data), state || a.state, run); return audit(run); }

/* ---------- copies of pages: packed, and deleted after 90 days. Findings and scores stay ---------- */
export const savePage = (run, n, p) => { db.prepare('INSERT INTO page VALUES(?,?,?,?,?) ON CONFLICT(run_id,path) DO UPDATE SET data=excluded.data, n=excluded.n').run(run, p.path, n, now(), gzipSync(JSON.stringify(p))); };
export const pages = (run) => db.prepare('SELECT data FROM page WHERE run_id=? ORDER BY n').all(run).map((r) => JSON.parse(gunzipSync(r.data)));
export const dropPages = (run) => db.prepare('DELETE FROM page WHERE run_id=?').run(run);
export const KEEP_DAYS = 90;
export function cleanUp(at = Date.now()) {
  const old = new Date(at - KEEP_DAYS * 864e5).toISOString(); db.prepare('DELETE FROM page WHERE at<?').run(old);
  for (const f of db.prepare("SELECT * FROM file WHERE kind='zip' AND at<?").all(old)) removeFile(f.site_id, f.id);
}

/* ---------- accepted findings ---------- */
export const accepted = (siteId) => Object.fromEntries(db.prepare('SELECT * FROM accepted WHERE site_id=?').all(siteId).map((r) => [r.finding, r]));
export const acceptFinding = (siteId, finding, reason, kind, run) => { db.prepare('INSERT INTO accepted VALUES(?,?,?,?,?,?) ON CONFLICT(site_id,finding) DO UPDATE SET reason=excluded.reason, kind=excluded.kind, run_id=excluded.run_id, at=excluded.at').run(siteId, finding, reason, kind, run, now()); };
export const unaccept = (siteId, finding) => db.prepare('DELETE FROM accepted WHERE site_id=? AND finding=?').run(siteId, finding);

/* ---------- small lists: fix results, answers of assistants, reports, cost ---------- */
export const addRecord = (siteId, run, kind, data) => Number(db.prepare('INSERT INTO record(site_id,run_id,kind,at,data) VALUES(?,?,?,?,?)').run(siteId, run, kind, now(), JSON.stringify(data)).lastInsertRowid);
export const records = (siteId, kind, run) => db.prepare(`SELECT * FROM record WHERE site_id=? AND kind=? ${run ? 'AND run_id=?' : ''} ORDER BY id`).all(...(run ? [siteId, kind, run] : [siteId, kind])).map(parse);
export const record = (id) => parse(db.prepare('SELECT * FROM record WHERE id=?').get(id));
export const saveRecord = (id, data) => db.prepare('UPDATE record SET data=? WHERE id=?').run(JSON.stringify(data), id);
export const allRecords = (kind) => db.prepare('SELECT * FROM record WHERE kind=? ORDER BY id').all(kind).map(parse);

/* ---------- files: site zips and pictures of tests ---------- */
export function addFile(siteId, run, kind, name, bytes) {
  const id = randomBytes(8).toString('hex'), clean = String(name).replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(-120) || 'file', dir = path.join(DATA, 'files', siteId);
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, id), bytes);
  db.prepare('INSERT INTO file VALUES(?,?,?,?,?,?,?)').run(id, siteId, run, kind, clean, bytes.length, now()); return id;
}
export const file = (siteId, id) => db.prepare('SELECT * FROM file WHERE site_id=? AND id=?').get(siteId, id) || null;
export const fileBytes = (f) => fs.readFileSync(path.join(DATA, 'files', f.site_id, f.id));
export function removeFile(siteId, id) { fs.rmSync(path.join(DATA, 'files', siteId, id), { force: true }); db.prepare('DELETE FROM file WHERE site_id=? AND id=?').run(siteId, id); }
