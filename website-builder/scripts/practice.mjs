// Puts the invented salon into the app, finished up to the first version, and writes its files into a folder so that every step can be tried by hand.
import fs from 'node:fs';
import path from 'node:path';
import { DATA } from '../src/config.mjs';
import { addFile, changeProject, createProject, projects } from '../src/db.mjs';
import * as W from '../src/work.mjs';
import { practicePdf, pictures, reply } from '../samples/practice.mjs';
import { readAnswers } from '../src/pdf/read.mjs';
import { fileQuestions } from '../src/flow.mjs';
import { draftedTexts } from '../src/launch.mjs';

const dir = path.join(DATA, 'practice-files'); fs.mkdirSync(dir, { recursive: true });
const pdf = Buffer.from(await practicePdf()), pics = await pictures();
fs.writeFileSync(path.join(dir, 'kumudini-lane-salon-answers.pdf'), pdf);
for (const x of pics) fs.writeFileSync(path.join(dir, x.name), x.bytes);
for (const n of ['1-facts-reply.txt', '2-plan-reply.txt', '3-content-reply.txt']) fs.writeFileSync(path.join(dir, n), reply(n));

if (projects().some((p) => p.data.practice)) console.log('\n  The practice client is already in the app.');
else {
  const p = createProject({ client: 'Practice: Kumudini Lane Salon', pack: 'SAL', contact: 'Rukmini Example', phone: '', email: '', pages: 6, rounds: 2, practice: true, straight: false, options: { off: [], lines: {}, known: {}, extra: [] } }), id = p.id, today = new Date().toISOString().slice(0, 10);
  W.done(id, 1); const file = addFile(id, 'answers', 'kumudini-lane-salon-answers.pdf', pdf);
  W.takeAnswers(id, { ...(await readAnswers(pdf, W.formOf(p))), file }); W.done(id, 2);
  for (const x of pics) addFile(id, 'picture', x.name, x.bytes, { shows: x.shows, who: x.who, permission: x.permission });
  fileQuestions(id); W.acceptReading(id, reply('1-facts-reply.txt'));
  W.editFacts(id, (s) => { s.conflicts.forEach((c) => { c.decision = { take: 0, at: today }; }); s.not_say_ok = s.business_ok = true; }); W.done(id, 3);
  W.acceptPlan(id, reply('2-plan-reply.txt')); W.approve(id, 'plan', 'Rukmini Example', today); W.done(id, 4);
  W.acceptContent(id, reply('3-content-reply.txt')); changeProject(id, (d) => { d.drafts_ok = Object.fromEntries(draftedTexts(id).map((t) => [t.key, today])); }); W.done(id, 5); await W.makeBuild(id, 'Practice');
  console.log('\n  The practice client “Practice: Kumudini Lane Salon” is in the app now, finished up to step 6. It is invented.');
}
console.log(`\n  Its files are here, so that you can try every step yourself:\n\n  ${dir}\n\n  How to try it: README.md, part 5.\n`);
