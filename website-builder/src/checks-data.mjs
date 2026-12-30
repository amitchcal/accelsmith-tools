// The 71 checks of the audit, shared with the audit tool. Loaded as data, never retyped.
import fs from 'node:fs';
import path from 'node:path';
import { ASSETS } from './config.mjs';
export const CHECKS = JSON.parse(fs.readFileSync(path.join(ASSETS, 'data', 'audit-checks.json'), 'utf8'));
export const checkById = new Map(CHECKS.checks.map((c) => [c.id, c]));
