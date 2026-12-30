// Puts the invented salon into the app, checked twice (before and after the corrections), and writes its files into a folder so that every step can be tried by hand.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { DATA } from '../src/config.mjs';
import { audits, changeAudit, changeSite, createSite, sites } from '../src/db.mjs';
import { begin, idle, takeReply } from '../src/work.mjs';
import { DOMAIN, NAME, practiceReply, practiceRequest, practiceZip } from '../samples/practice.mjs';

const dir = path.join(DATA, 'practice-files'); fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, '1-site-with-faults.zip'), await practiceZip(false)); fs.writeFileSync(path.join(dir, '2-site-corrected.zip'), await practiceZip(true)); fs.writeFileSync(path.join(dir, 'audit-request.json'), JSON.stringify(practiceRequest({ request_id: randomUUID(), project_key: 'palash-lane-salon-by-file' }), null, 2)); fs.writeFileSync(path.join(dir, 'reply-for-step-4.txt'), practiceReply());
if (sites().some((s) => s.data.practice)) console.log('\n  The practice site is already in the app.');
else {
  const s = createSite({ name: NAME, domain: DOMAIN, place: 'Lake Gardens, Kolkata', practice: true }, 'practice-palash-lane-salon'), go = async (good, previous) => { const a = await begin(practiceRequest({ request_id: randomUUID(), project_key: s.key, build_id: good ? 'corrected copy' : 'first copy', previous_run_id: previous }), { siteId: s.id, zip: await practiceZip(good), zipName: good ? '2-site-corrected.zip' : '1-site-with-faults.zip', place: 'Lake Gardens, Kolkata' }); await idle(); takeReply(a.run_id, practiceReply()); return a.run_id; };
  const first = await go(false, null); changeAudit(first, (d) => { d.done = { ...d.done, 5: true, 6: true, 7: true }; d.step = 7; }); await go(true, first); changeSite(s.id, (d) => { d.name = `Practice: ${NAME}`; }); console.log(`\n  “Practice: ${NAME}” is in the app now with ${audits(s.id).length} checks: before and after the corrections. It is invented.`);
}
console.log(`\n  Its files are here, so that you can try every step yourself:\n\n  ${dir}\n\n  How to try it: README.md, part 3.\n`);
