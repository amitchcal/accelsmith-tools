// Places and server settings. Everything a person may change sits in environment variables or in the app's settings screen.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = path.resolve(process.env.SITE_BUILDER_DATA || path.join(ROOT, 'data'));
export const ASSETS = path.join(ROOT, 'assets');
export const PORT = Number(process.env.PORT || 4310);
// 127.0.0.1 = only this computer. start-wifi.bat sets 0.0.0.0 so that a phone on the same Wi-Fi can open the preview.
export const HOST = process.env.HOST || '127.0.0.1';
// Set only when the app runs behind a public https address.
export const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');

export const DEFAULTS = {
  tool_name: 'AccelSmith Site Builder',
  owner_business: 'AccelSmith',
  owner_reply_email: '',
  theme: 'ember',
  audit_tool_address: '',
  audit_tool_key: '',
  run_way: 'paste', // paste | automatic | own
  ai: { provider: 'anthropic', model: '', key: '', base_url: '', price_in: 0, price_out: 0, usd_inr: 0, monthly_limit_inr: 500 },
  banned_words: ['seamless', 'ecosystem', 'empower', 'leverage', 'robust', 'cutting-edge', 'unlock', 'transform', 'holistic', 'tailored',
    'solutions provider', 'one-stop', 'world-class', 'next-generation', 'best-in-class', 'unparalleled', 'revolutionary', "in today's world"],
};

export function ensureData() {
  for (const d of ['', 'files', 'builds']) fs.mkdirSync(path.join(DATA, d), { recursive: true });
}
