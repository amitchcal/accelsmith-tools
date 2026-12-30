// Step 8: what must be settled before the launch pack exists, the pack itself, the guide and the report (WB-0905, WB-1106, WB-1201).
import fs from 'node:fs';
import path from 'node:path';
import { ASSETS } from './config.mjs';
import { changeProject, project, rows, setting } from './db.mjs';
import { pack } from './bank.mjs';
import { usable } from './facts.mjs';
import { markersIn } from './sitechecks.mjs';
import { mailSample } from './site/php.mjs';
import { longDate } from './site/render.mjs';
import { pdfWriter } from './pdf/tools.mjs';
import { approvals, buildFiles, buildOf, contentFaults, contentOf, factsOf, images, madeFrom, siteZip, zip } from './work.mjs';
import { auditState, lastResult } from './audit.mjs';
import { checkById } from './checks-data.mjs';

/** Which window widths a measurement looked at, in words. Builds measured before 30 December 2026 have three and no list. */
export const seenAt = (m) => (m.widths?.length ? `${m.widths.length} window widths from ${Math.min(...m.widths)} to ${Math.max(...m.widths)} pixels, with a scrollbar as on Windows` : '360, 768 and 1280 pixels');
export const HAND = JSON.parse(fs.readFileSync(path.join(ASSETS, 'data', 'hand-tests.json'), 'utf8'));
export const handOf = (step) => HAND.filter((h) => h.step === step);
export function fill(id, text) { const b = factsOf(id)?.business || {}, n = buildOf(id)?.name || 'build number'; return text.replaceAll('{domain}', b.domain || 'your-domain').replaceAll('{number}', n); }

/** Everything that still stands in the way of a launch pack, one line each. Empty = the pack can be made. */
export function launchBlockers(id) {
  const p = project(id), s = factsOf(id), c = contentOf(id), b = buildOf(id), out = [], add = (what, where) => out.push({ what, where });
  if (!b || !c || !s) return [{ what: 'There is no finished build yet.', where: 6 }];
  for (const m of markersIn(c)) add(`Open marker on ${m.page}: ${m.marker.replace(/^\[\[|\]\]$/g, '')}`, 3);
  for (const m of b.markers) if (!markersIn(c).some((x) => x.marker.includes(m.what))) add(`Open marker on ${m.page}: ${m.what}`, 3);
  for (const x of s.conflicts) if (!x.decision) add(`Open conflict: ${x.topic}`, 3);
  for (const f of s.facts) if (f.status === 'from call' && !f.confirmed_at) add(`${f.id} is known only from a call. The client must confirm it: ${f.label}`, 3);
  for (const x of contentFaults(id, c)) if (x.level === 'error') add(`${x.page}, ${x.section}: ${x.message}`, 5); else if (x.level === 'ask') add(`${x.page}, ${x.section}: please decide on “${x.words}”.`, 5);
  for (const d of draftedTexts(id)) if (!p.data.drafts_ok?.[d.key]) add(`A text drafted for the client is not approved: ${d.what}`, 5);
  for (const k of ['privacy', 'terms']) if (!p.data.legal_ok?.[k]) add(`The ${k} page is still a draft. It needs the client’s yes after a look by their lawyer.`, 6);
  for (const x of b.checks) if (x.level === 'error') add(`${x.page}: ${x.message}`, 6);
  const used = new Set(c.pages.flatMap((q) => q.sections.flatMap((x) => x.items.map((i) => i.picture))).filter(Boolean)), ok = new Set(images(id).filter((f) => f.data.permission === 'yes').map((f) => f.name));
  for (const n of used) if (!ok.has(n)) add(images(id).some((f) => f.name === n) ? `The picture ${n} is not released: say what it shows, who is in it, and that permission is there.` : `The picture ${n} was not received.`, 3);
  for (const x of s.confirm) if (!x.done) add(`Not confirmed by the client: ${x.text}`, 8);
  if (!s.business.domain) add('The domain of the website is not known (J1).', 3);
  if (b.made_from !== madeFrom(id)) add('The text, the look or the facts have changed since the last build. Make a new build.', 6);
  if (!approvals(id, 'build').some((a) => a.data.build === b.name)) add(`${b.name} has not been approved by the client.`, 6);
  return out;
}
/** Texts written for the client: the ones the AI lists, and every section marked as drafted. */
export function draftedTexts(id) {
  const c = contentOf(id); if (!c) return []; const out = [];
  for (const p of c.pages) for (const s of p.sections) if (s.state === 'drafted') out.push({ key: `${p.address}#${s.id}`, what: `${s.heading || s.id} on ${p.name}`, text: [...s.text, ...s.items.map((i) => [i.title, i.text].filter(Boolean).join(': '))].join('\n') });
  if (c.auto_reply.body && (usable(factsOf(id)).get('H4')?.draft || !usable(factsOf(id)).get('H4'))) out.push({ key: 'auto_reply', what: 'Automatic reply', text: `${c.auto_reply.subject}\n${c.auto_reply.body}` });
  return out;
}

const kit = async (id, title, sub) => { const w = await pdfWriter({ accent: '#a8401c' }); await w.text(title, { bold: true, size: 20, after: 3 }); await w.text(sub, { size: 10, soft: true, after: 4 }); w.rule(); return { w, h: async (t) => { w.keep(70); w.gap(10); await w.text(t, { bold: true, size: 13, accent: true, after: 4 }); }, p: (t, o) => w.text(t, { after: 4, ...o }), li: (t) => w.text(`• ${t}`, { after: 1 }), end: async () => { w.footer(title); w.doc.setTitle(title); return Buffer.from(await w.doc.save()); } }; };
export async function approvalPdf(id) {
  const p = project(id), s = factsOf(id), b = buildOf(id), c = contentOf(id), k = await kit(id, 'What you are approving', `${s.business.name}  |  ${b.name}  |  ${longDate(new Date().toISOString())}`);
  await k.p(`Please look through these points and the first version of the website. Then answer in writing: “I approve ${b.name}.”`);
  await k.h('Texts we drafted for you'); const d = draftedTexts(id); if (!d.length) await k.p('None.'); for (const x of d) { await k.p(x.what, { bold: true, after: 1 }); await k.p(x.text); }
  await k.h('Prices'); let n = 0; for (const q of c.pages) for (const x of q.sections) if (['price_list', 'menu'].includes(x.type)) { n++; for (const t of x.text) await k.p(t); for (const i of x.items) await k.li(`${i.title}: ${i.price || 'Ask us'}`); } if (!n) await k.p('The site shows no prices.');
  await k.h('Pictures'); const pics = images(id); if (!pics.length) await k.p('None.'); for (const f of pics) await k.li(`${f.name}: ${f.data.shows || 'not described'}. Shown: ${f.data.who || 'not said'}. Permission: ${f.data.permission === 'yes' ? 'yes' : 'no, not used'}`);
  await k.h('Please confirm'); for (const x of s.confirm) await k.li(x.text);
  await k.h('Privacy and terms'); await k.p('Both pages are drafts that describe the form and the storage of this website. Please have them checked by your lawyer before you approve them.');
  await k.h('Contact details on the site'); for (const [t, v] of [['Phone', s.business.phone], ['WhatsApp', s.business.whatsapp], ['Email', s.business.email], ['Address', s.business.address], ['Hours', s.business.hours], ['Enquiries go to', s.business.enquiries_to]]) if (v) await k.li(`${t}: ${v}`);
  void p; return k.end();
}
export async function guidePdf(id) {
  const s = factsOf(id), u = usable(s), k = await kit(id, 'Your website: a short guide', `${s.business.name}  |  https://${s.business.domain}`), owner = setting('owner_business'), mail = setting('owner_reply_email');
  await k.h('Who looks after it'); await k.p(u.get('J7')?.text || 'Please name one person who asks for changes.');
  await k.h('How to ask for a change'); for (const t of ['Which page: its name in the menu.', 'Which line: copy the sentence as it stands now.', 'The new text, exactly as it should read.', 'A picture if needed, with a yes from everyone in it.']) await k.li(t); await k.p(`Send it to ${owner}${mail ? `, ${mail}` : ''}.`);
  await k.h('What not to do'); await k.p('Please do not edit the files on the server by hand. The next version would write over them.');
  if (buildOf(id).sender === 'php') { await k.h('Enquiries'); await k.p(`They arrive at ${s.business.enquiries_to}. A copy stays on the server in the folder “enquiries”, beside the public folder. Answer with Reply: the address of the visitor is already there.`); }
  await k.h('Prices, hours and offers'); await k.p('Tell us as soon as one of them changes. A visitor believes what stands on the page.');
  await k.h('Renewals'); await k.p(`Domain: ${u.get('J1')?.text || 'not known'}. Please renew the domain and the hosting in time. If one of them ends, the website and the email stop.`);
  return k.end();
}
export async function reportPdf(id) {
  const p = project(id), s = factsOf(id), b = buildOf(id), l = auditState(id), k = await kit(id, 'Project report', `${s.business.name}  |  ${pack(p.data.pack).name}  |  ${longDate(new Date().toISOString())}`), when = (d) => (d ? longDate(d.length === 10 ? `${d}T06:00:00Z` : d) : '');
  if (p.data.practice) await k.p('PRACTICE PROJECT with an invented business. Not a real client.', { bold: true });
  await k.h('Build'); await k.p(`${b.name} of ${when(b.date)}, ${b.pages.length} pages: ${b.pages.map((x) => x.name).join(', ')}.`);
  await k.h('Approvals'); const ap = approvals(id); if (!ap.length) await k.p('None yet.'); for (const a of ap) await k.li(`${a.data.what}${a.data.build ? ` (${a.data.build})` : ''}: ${a.data.name}, ${when(a.data.date)}`);
  await k.h('Audit'); const a = lastResult(id); if (!a) await k.p('No audit has been made.'); else { const x = a.data.result.scores; await k.p(`Last result for ${a.data.build_name}: search engines ${x.seo ?? 'not judged'}, answers ${x.aeo ?? 'not judged'}, AI assistants ${x.geo ?? 'not judged'}. Decision: ${a.data.decision?.decision}. ${a.data.decision?.reason || ''}`); await k.p('The scores measure technical signals. They do not promise rankings, visits or mentions by AI assistants.', { soft: true }); }
  const acc = Object.entries(l.accepted); if (acc.length) { await k.p('Accepted as they are:', { bold: true }); for (const [i, r] of acc) await k.li(`${checkById.get(i)?.title || i}: ${r}`); }
  await k.h('Tests by hand'); for (const h of HAND) { const r = p.data.hands[h.id]; await k.li(`${h.id} ${h.title}: ${r ? `${{ done: 'done', pass: 'passed', fail: 'FAILED', skip: 'not needed' }[r.result] || r.result}, ${when(r.date)}${r.note ? `. ${r.note}` : ''}` : 'open'}`); }
  await k.h('Measured in the browser'); await k.p(b.measured ? `${b.measured.pages} pages at ${seenAt(b.measured)}: ${b.measured.faults.length ? `${b.measured.faults.length} points found` : 'no fault found'}.` : 'Not measured for this build. See WM-07.'); await k.p('Speed (Lighthouse): not measured by this app. See WM-15.');
  await k.h('Review points'); const rp = rows(id, 'review_point'); if (!rp.length) await k.p('None.'); for (const r of rp) await k.li(`Round ${r.data.round}, ${r.data.page}: ${r.data.want} (${r.data.state})`);
  await k.h('For later'); const c = contentOf(id), lt = c.later || []; if (!lt.length) await k.p('Nothing noted.'); for (const x of lt) await k.li(typeof x === 'string' ? x : x.what || x.wish || JSON.stringify(x));
  await k.h('Renewals'); await k.p(`Domain: ${p.data.renewals?.domain || 'not noted'}. Hosting: ${p.data.renewals?.hosting || 'not noted'}.`);
  await k.h('Cost'); const cost = rows(id, 'cost').reduce((x, r) => x + r.data.inr, 0); await k.p(cost ? `₹${cost.toLocaleString('en-IN', { maximumFractionDigits: 2 })} for automatic writing (estimated from the prices in Settings).` : 'No AI account was charged by this app.');
  return k.end();
}
const HOST = (domain, form) => `HOW TO PUT THE SITE ONLINE (the same steps are on the screen of step 8, WM-11 to WM-19)\r\n\r\n1. Get the written yes of the client first (WM-11).\r\n2. Download what is online now and keep it (WM-12).\r\n3. In the file manager of the hosting panel, open the public folder, usually public_html.\r\n4. Upload site.zip and extract it there. index.html must lie directly in the public folder.\r\n5. Delete site.zip from the public folder.\r\n${form ? '6. Upload mail-settings-sample.php one level ABOVE the public folder, rename it to mail-settings.php and fill it in.\r\n' : ''}7. Switch on the security certificate and Force HTTPS.\r\n8. Open https://${domain} in a private window and on your phone.\r\n9. Send a real enquiry as a test (WM-14).\r\n`;
export async function launchPack(id) {
  const stop = launchBlockers(id); if (stop.length) { const e = new Error(`The launch pack is not ready. ${stop.length} ${stop.length === 1 ? 'point is' : 'points are'} open.`); e.blockers = stop; throw e; }
  const b = buildOf(id), s = factsOf(id), form = b.sender === 'php', out = new Map([['site.zip', await siteZip(id, b.number)], ['HOW TO PUT IT ONLINE.txt', HOST(s.business.domain, form)], ['guide-for-the-client.pdf', await guidePdf(id)], ['project-report.pdf', await reportPdf(id)]]);
  if (form) out.set('mail-settings-sample.php', mailSample(s.business));
  changeProject(id, (d) => { d.launch = { build: b.name, at: new Date().toISOString() }; });
  return zip(out);
}
/** All of one project as one zip (for safe keeping, or to hand over). */
export async function projectZip(id) {
  const p = project(id), out = new Map([['project.json', JSON.stringify({ project: p, records: Object.fromEntries(['answer_set', 'facts', 'plan', 'look', 'content', 'build', 'approval', 'review_point', 'audit', 'fix', 'cost'].map((k) => [k, rows(id, k)])) }, null, 1)]]), { files, fileBytes } = await import('./db.mjs');
  for (const f of files(id)) out.set(`files/${f.kind}/${f.id.slice(0, 4)}-${f.name}`, fileBytes(f));
  const b = buildOf(id); if (b) for (const [n, x] of buildFiles(id, b.number)) out.set(`site/${n}`, x);
  return zip(out);
}
