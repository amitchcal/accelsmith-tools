// Places and server settings. Everything a person may change sits in environment variables or in the app's settings screen.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = path.resolve(process.env.SITE_CHECK_DATA || path.join(ROOT, 'data'));
export const ASSETS = path.join(ROOT, 'assets');
export const PORT = Number(process.env.PORT || 4320);
// 127.0.0.1 = only this computer. start-wifi.bat sets 0.0.0.0 so that a phone on the same Wi-Fi can open a report.
export const HOST = process.env.HOST || '127.0.0.1';
// Set only when the app runs behind a public https address.
export const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');

export const DEFAULTS = {
  tool_name: 'AccelSmith Site Check',
  owner_business: 'AccelSmith',
  owner_reply_email: 'info@accelsmith.com',
  theme: 'staff',
  page_limit: 50,
  // The Website Builder on this same computer. The only private address the app will ever open, and only its preview folder.
  builder_address: 'http://localhost:4310',
  link_key: null, // { hash, hint, at }
  link_api: false, // may an audit asked for over the link use the paid way?
  psi_key: '',
  crawlers: null, // null = the list in audit-checks.json
  reading_prompt: null, // null = the original. Otherwise { version, text }
  ai: { provider: 'anthropic', model: '', key: '', base_url: '', price_in: 0, price_out: 0, usd_inr: 0, monthly_limit_inr: 500 },
};

export function ensureData() {
  for (const d of ['', 'files']) fs.mkdirSync(path.join(DATA, d), { recursive: true });
}
