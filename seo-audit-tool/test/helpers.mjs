// Each test file works in its own empty data folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.SITE_CHECK_DATA ||= fs.mkdtempSync(path.join(os.tmpdir(), 'site-check-test-'));
