// The 71 checks. Loaded as data, never retyped. The app does not start if the file is damaged.
import fs from 'node:fs';
import path from 'node:path';
import { ASSETS } from './config.mjs';

export const CHECKS = JSON.parse(fs.readFileSync(path.join(ASSETS, 'data', 'audit-checks.json'), 'utf8'));
export const checkById = new Map(CHECKS.checks.map((c) => [c.id, c]));
if (CHECKS.checks.length !== 71 || checkById.size !== 71) throw new Error('The file assets/data/audit-checks.json does not hold 71 different checks. Get the app again from GitHub.');

export const RULES = CHECKS.checks.filter((c) => c.how === 'rule');
export const READING = CHECKS.checks.filter((c) => c.how === 'reading');
export const LEVELS = CHECKS.severity_order;
export const HANDS = JSON.parse(fs.readFileSync(path.join(ASSETS, 'data', 'hand-tests.json'), 'utf8'));
export const NOTE = 'Scores measure technical signals. They do not promise rankings, visits or mentions by AI assistants.';

/** Which results the test of a check allows, read from its own words: "fail medium", "warn low", "not_assessed". */
export function allowed(c) {
  const out = new Set(['pass none']);
  for (const m of c.test.matchAll(/\b(fail|warn)\s+(critical|high|medium|low|info)\b/gi)) out.add(`${m[1].toLowerCase()} ${m[2].toLowerCase()}`);
  if (/not_assessed/.test(c.test)) out.add('not_assessed none');
  return out;
}
