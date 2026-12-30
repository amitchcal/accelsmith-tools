// Each test file works in its own empty data folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.SITE_BUILDER_DATA ||= fs.mkdtempSync(path.join(os.tmpdir(), 'site-builder-test-'));
export const bank = JSON.parse(fs.readFileSync(new URL('../assets/data/question-bank.json', import.meta.url), 'utf8'));
export const practice = () => structuredClone(bank.practice.client_answers);
