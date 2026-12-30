// Copies the whole data folder into one zip beside the app, in the folder "backups". The app may stay open.
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { DATA, ROOT } from '../src/config.mjs';
import { db } from '../src/db.mjs';

const zip = new JSZip(), tmp = path.join(DATA, `backup-${process.pid}.db`); let n = 0;
db.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`); // a clean copy of the database, also while the app is running
zip.file('data/site-builder.db', fs.readFileSync(tmp)); fs.rmSync(tmp);
const walk = (d, base) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f, `${base}${e.name}/`); else if (!/\.db(-wal|-shm)?$/.test(e.name)) { zip.file(base + e.name, fs.readFileSync(f)); n++; } } };
walk(DATA, 'data/');
const dir = path.resolve(process.env.BACKUP_TO || path.join(ROOT, 'backups')); fs.mkdirSync(dir, { recursive: true });
const t = new Date(Date.now() + 330 * 60e3).toISOString(), name = path.join(dir, `site-builder-${t.slice(0, 10)}-${t.slice(11, 16).replace(':', '')}.zip`);
fs.writeFileSync(name, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
console.log(`\n  Backup made: ${name}\n  It holds the database and ${n} files. It contains client data: keep it private, for example in your OneDrive.\n  To go back to it: close the app, rename the folder "data" to "data-old", and unpack this zip here.\n`);
