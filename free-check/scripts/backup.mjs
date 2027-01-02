// Copies the folder data (your own checks and business details) into backups, with the date and time.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../src/store.mjs';
const from = path.join(ROOT, 'data');
if (!fs.existsSync(from)) { console.log('\n  There is nothing of your own to copy yet.'); process.exit(0); }
const d = new Date(), two = (n) => String(n).padStart(2, '0');
const to = path.join(ROOT, 'backups', `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}.${two(d.getMinutes())}.${two(d.getSeconds())}`);
fs.cpSync(from, to, { recursive: true });
console.log(`\n  Copied to: ${to}\n  Now copy that folder into your OneDrive.`);
