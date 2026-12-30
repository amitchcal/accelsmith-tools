// What each step does with a project. The screens only call these functions.
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { DATA } from './config.mjs';
import { addRow, addVersion, changeProject, file, files, fileBytes, project, projects, rows, saveFile, saveRow, setting, sha256, version, versions } from './db.mjs';
import { composeForm, pack } from './bank.mjs';
import { addFollowUp, buildFacts, codeFollowUps, mergeReading, questionsForClient, usable } from './facts.mjs';
import { ownPlanAndContent, fieldFor, later } from './ownwords.mjs';
import { buildPrompt } from './prompt.mjs';
import { readReply, shapeContent, shapePlan, shapeSection } from './reply.mjs';
import { addMarkers, checkContent, sectionTexts } from './textchecks.mjs';
import { settleLook } from './look.mjs';
import { renderSite } from './site/render.mjs';
import { logoColours, webPicture } from './site/art.mjs';
import { checkSite, openMarkers } from './sitechecks.mjs';
import sharp from 'sharp';

export const formOf = (p) => composeForm(p.data.pack, p.data.options || {});
export const factsOf = (id) => version(id, 'facts')?.data || null;
export const planOf = (id) => version(id, 'plan')?.data || null;
export const contentOf = (id) => version(id, 'content')?.data || null;
export const lookOf = (id) => version(id, 'look')?.data || null;
export const buildOf = (id) => version(id, 'build')?.data || null;
export const images = (id) => files(id).filter((f) => ['picture', 'logo'].includes(f.kind));

/* ---------- steps: done, and "needs a new run" when an earlier one changes ---------- */
export const STEPS = ['Client', 'Form and PDF', 'Read the answers', 'Plan', 'Text', 'First version and review', 'Audit and corrections', 'Launch pack and tests'];
export function done(id, n) { changeProject(id, (d) => { d.done[n] = new Date().toISOString(); delete d.stale[n]; d.step = Math.max(d.step, Math.min(n + 1, 8)); }); }
const MADE = { 4: 'plan', 5: 'content', 6: 'build' };
export function changed(id, n, why) { changeProject(id, (d) => { for (let m = n + 1; m <= 8; m++) if (d.done[m] || (MADE[m] && d.current[MADE[m]])) d.stale[m] = why; }); }

export const clearStale = (id, n) => changeProject(id, (d) => { delete d.stale[n]; });
/** Opens a step without marking the ones before it as done ("Run straight through"). */
export const reach = (id, n) => changeProject(id, (d) => { d.step = Math.max(d.step, n); });
export const answersOf = (id) => version(id, 'answer_set')?.data || null;
export const markLooked = (id) => changeProject(id, (d) => { d.looked_through = d.current.answer_set; });

/* ---------- step 2 and 3 ---------- */
/** Refuses answers that belong to another client. Returns a list of things to stop for. */
export function answerStops(p, a) {
  const out = [], low = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (a.project_key && a.project_key !== p.key) out.push(`These answers belong to the project “${a.project_key}”, not to “${p.key}”.`);
  if (a.pack && a.pack !== p.data.pack) out.push(`These answers are for another industry (${pack(a.pack)?.name || a.pack}).`);
  if (a.client && low(a.client) !== low(p.data.client)) out.push(`The client in this file is “${a.client}”, not “${p.data.client}”.`);
  if (!a.consent?.agreed) out.push('The client’s agreement to the use of the answers is missing. Ask the client to tick it in the form and to send the PDF again.');
  return out;
}
export function takeAnswers(id, read) {
  const p = project(id), v = addVersion(id, 'answer_set', { way: read.way, reason: read.reason, checksum: read.checksum || '', code: read.code || '', ...read.answers });
  makeFacts(id); changed(id, 2, 'new answers have come in');
  return { version: v, project: p };
}
export function makeFacts(id) {
  const p = project(id), a = version(id, 'answer_set').data, before = factsOf(id), form = formOf(p);
  const set = buildFacts(form, a, before);
  codeFollowUps(set, form, files(id).filter((f) => f.kind !== 'answers'), a.files_listed);
  addVersion(id, 'facts', set);
  return set;
}
/** What the site is really made of. A new question or a tick changes the fact list, but not the site. */
const factSig = (s) => sha256(JSON.stringify([...usable(s).values()].map((f) => [f.id, f.text, f.draft])));
const businessSig = (s) => sha256(JSON.stringify([s.business, s.not_say, s.no_profiles]));
export const madeFrom = (id) => { const p = project(id), s = factsOf(id); return [p.data.current.content, p.data.current.look, factSig(s), businessSig(s), sha256(JSON.stringify([p.data.crawlers || null, p.data.sender || null, p.data.chat || null, p.data.legal_text || null, p.data.redirects || [], images(id).map((f) => [f.sha, f.data])]))].join('|'); };
/** Change the current facts and keep the old version. */
export function editFacts(id, fn, why = 'the facts were changed') {
  const old = factsOf(id), s = structuredClone(old); fn(s); addVersion(id, 'facts', s);
  if (factSig(s) !== factSig(old)) changed(id, 3, why); else if (businessSig(s) !== businessSig(old)) changed(id, 5, why);
  return s;
}
export const okFiles = (id) => images(id).filter((f) => f.data.shows && f.data.who && f.data.permission === 'yes');

/* ---------- prompts and their replies ---------- */
export function promptFor(id, task, more = {}) {
  const p = project(id), set = factsOf(id);
  return buildPrompt(task, { p, set, form: formOf(p), plan: task === 'plan' ? null : planForPrompt(planOf(id)), files: images(id), look: lookOf(id) || suggestedLook(id), ...more });
}
const planForPrompt = (plan) => plan && { headline: plan.headlines[plan.chosen || 0], pages: plan.pages, look: undefined };
function suggestedLook(id) { const p = project(id), f = usable(factsOf(id)); return settleLook({ key: p.key, packId: p.data.pack, words: f.get('G4')?.text || '', logo: p.data.logo_colours || [] }); }

export function acceptReading(id, text) {
  const r = readReply(text); let dropped;
  editFacts(id, (s) => { dropped = mergeReading(s, r); s.read_by = 'reading'; }, 'the answers were read again');
  return dropped;
}
const otherLooks = (id) => projects().filter((x) => x.id !== id).map((x) => lookOf(x.id)).filter(Boolean);

export function acceptPlan(id, text) {
  const r = readReply(text), { plan, faults } = shapePlan(r), u = usable(factsOf(id)), p = project(id);
  const known = new Set(u.keys());
  for (const x of plan.pages) { x.address = x.address === '//' ? '/' : x.address; x.sections = x.sections.filter((s) => s.type !== 'legal'); for (const s of x.sections) { const bad = s.source.filter((i) => !known.has(i.split('.')[0])); if (bad.length) faults.push(`${x.name}: ${bad.join(', ')} has no usable answer.`); s.source = s.source.filter((i) => !bad.includes(i)); if (!s.source.length) faults.push(`${x.name}: the section "${s.type}" names no question.`); } }
  plan.pages = plan.pages.filter((x) => !/^\/(privacy|terms)/.test(x.address));
  const seen = new Set(); for (const x of plan.pages) { if (seen.has(x.address)) faults.push(`Two pages have the address ${x.address}.`); seen.add(x.address); }
  for (const need of ['/', '/about/', '/contact/']) if (!seen.has(need)) faults.push(`The page ${need} is missing.`);
  for (const h of plan.headlines) if (h.headline.split(/\s+/).length > 9) faults.push(`The headline “${h.headline}” has more than nine words.`);
  if (faults.length) return { faults };
  mergeSide(id, r); savePlan(id, { ...plan, chosen: 0, way: 'ai' }, r.look || {});
  return { faults: [], plan, project: p };
}
/** Conflicts and questions that turn up while writing go back to the fact screen. */
function mergeSide(id, r) {
  if (!(r.follow_ups?.length || r.conflicts?.length || r.ignored_instructions?.length || r.offers_without_end?.length)) return [];
  const s = structuredClone(factsOf(id)), n = s.conflicts.length, dropped = mergeReading(s, r);
  if (JSON.stringify(s) !== JSON.stringify(factsOf(id))) addVersion(id, 'facts', s);
  return s.conflicts.length > n ? ['A new conflict was found. Settle it in step 3.'] : dropped;
}
export function savePlan(id, plan, wish = null) {
  addVersion(id, 'plan', plan);
  if (wish || !lookOf(id)) { const p = project(id), u = usable(factsOf(id)); addVersion(id, 'look', settleLook({ key: p.key, packId: p.data.pack, wish: wish || {}, words: u.get('G4')?.text || '', logo: p.data.logo_colours || [], others: otherLooks(id) })); }
  changed(id, 4, 'the plan was changed');
}
export function saveLook(id, look) { addVersion(id, 'look', look); changed(id, 5, 'the look was changed'); }
export const note = (id, rowId, data) => saveRow(id, rowId, data);
/** The same first screen, fonts and order of sections as another project? (WB-0503) */
export function twin(id) {
  const me = lookOf(id), mine = planOf(id); if (!me || !mine) return null;
  const order = (pl) => pl.pages.find((x) => x.address === '/')?.sections.map((s) => s.type).join() || '';
  return projects().find((x) => x.id !== id && x.data.pack === project(id).data.pack && lookOf(x.id)?.hero === me.hero && lookOf(x.id)?.font_pair === me.font_pair && planOf(x.id) && order(planOf(x.id)) === order(mine)) || null;
}

export function checkCtx(id) {
  const p = project(id), s = factsOf(id);
  return { banned: setting('banned_words'), notSay: s.not_say, business: s.business, accepted: new Set(p.data.accepted_claims || []), files: okFiles(id) };
}
export const contentFaults = (id, c = contentOf(id)) => (c ? checkContent(c, usable(factsOf(id)), checkCtx(id)) : []);
/** Brings a content reply into order: chosen headline, page data from the plan, markers, form fields from H2. */
function settleContent(id, content) {
  const plan = planOf(id), set = factsOf(id), u = usable(set), b = set.business, notes = [];
  for (const p of content.pages) { const q = plan.pages.find((x) => x.address === p.address); if (q) { p.name ||= q.name; p.phrase ||= q.phrase; p.purpose ||= q.purpose; p.next_action ||= q.next_action; } }
  content.pages.sort((a, c) => plan.pages.findIndex((x) => x.address === a.address) - plan.pages.findIndex((x) => x.address === c.address));
  const home = content.pages.find((p) => p.address === '/'), head = plan.headlines[plan.chosen || 0]; if (home && head) home.headline = head.headline;
  const h2 = u.get('H2')?.value, want = Array.isArray(h2) && h2.length ? h2.map(fieldFor) : content.form.fields; // the client decided on the fields
  const extra = content.form.fields.filter((f) => !want.some((w) => w.label.toLowerCase() === f.label.toLowerCase()) && u.get('H2')?.note?.toLowerCase().includes(f.label.toLowerCase().split(' ')[0]));
  content.form.fields = [...want.map((w) => ({ ...w, options: content.form.fields.find((f) => f.label === w.label)?.options || [] })), ...extra];
  content.form.success ||= `Thank you. ${b.name} has received your message.`; content.form.error ||= 'The message could not be sent. Please call us.'; content.form.consent ||= `I agree that ${b.name} uses these details to answer me.`;
  if (!content.later?.length) content.later = later(u);
  notes.push(...addMarkers(content, set).map((x) => `A marker was added on ${x}`));
  for (const x of content.follow_ups || []) if (x?.question) addFollowUp(set, { id: String(x.id || '').split('.')[0], question: x.question, why: x.why || '', found: 'writing' });
  return notes;
}
export function saveContent(id, content, why = 'the text was changed') { addVersion(id, 'content', content); changed(id, 5, why); }
export function acceptContent(id, text) {
  const r = readReply(text), { content, faults } = shapeContent(r), plan = planOf(id);
  for (const q of plan.pages) if (!content.pages.some((p) => p.address === q.address)) faults.push(`The page ${q.address} (${q.name}) is missing.`);
  content.pages = content.pages.filter((p) => plan.pages.some((q) => q.address === p.address));
  if (faults.length) return { faults };
  const notes = settleContent(id, content), s = contentFaults(id, content);
  mergeSide(id, r); saveContent(id, content);
  return { faults: [], notes, checks: s };
}
export function ownWords(id) {
  const p = project(id), s = factsOf(id), { plan, content } = ownPlanAndContent({ p, set: s });
  savePlan(id, { ...plan, way: 'own' }, {}); settleContent(id, content); saveContent(id, content);
  return { plan, content };
}

/** One section or the top of one page is written again. The rest stays word for word. */
export function sectionOf(content, address, sid) { const page = content.pages.find((p) => p.address === address); return { page, section: page?.sections.find((s) => s.id === sid) }; }
export function rewritePrompt(id, address, sid, wish) {
  const { page, section } = sectionOf(contentOf(id), address, sid); if (!page) throw new Error('This page does not exist.');
  const old = section ? { address, sections: [section] } : Object.fromEntries(['address', 'title', 'description', 'headline', 'h1', 'phrase'].map((k) => [k, page[k]]));
  return promptFor(id, 'section', { oldText: old, change: `Page ${address}, ${section ? `section ${sid}` : 'title, description, headline and h1'}: ${wish}` });
}
/** Returns the changed content without saving it, with what was there before and after. */
export function applySection(id, address, sid, text) {
  const r = readReply(text), content = structuredClone(contentOf(id)), { page, section } = sectionOf(content, address, sid), from = (r.pages || []).find((p) => !p.address || p.address === address) || r;
  if (section) {
    const src = from.sections?.[0] || (from.type ? from : null); if (!src) throw new Error('The reply does not hold the section.');
    const fresh = shapeSection({ ...src, id: sid }, page, 0), before = sectionTexts(section).join('\n'); if (!fresh.source.length) fresh.source = section.source;
    Object.assign(section, fresh, { id: sid }); addMarkers(content, factsOf(id));
    return { content, before, after: sectionTexts(section).join('\n') };
  }
  const keys = ['title', 'description', 'headline', 'h1', 'phrase'], before = keys.map((k) => page[k]).join('\n'); for (const k of keys) if (typeof from[k] === 'string' && from[k]) page[k] = from[k].trim();
  return { content, before, after: keys.map((k) => page[k]).join('\n') };
}

/* ---------- pictures ---------- */
const cache = new Map();
export async function sitePictures(id) {
  const out = new Map();
  for (const f of okFiles(id).filter((x) => x.kind === 'picture')) {
    if (!cache.has(f.sha)) cache.set(f.sha, await webPicture(fileBytes(f), f.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'picture'));
    out.set(f.name, { ...cache.get(f.sha), about: `${f.data.shows}${f.data.label3d ? ' (artist’s impression)' : ''}` });
  }
  return out;
}
export async function siteLogo(id) {
  const f = images(id).find((x) => x.kind === 'logo' && x.data.permission === 'yes'); if (!f) return null;
  const isSvg = /\.svg$/i.test(f.name) || fileBytes(f).subarray(0, 300).toString().includes('<svg');
  const out = await sharp(fileBytes(f), { density: isSvg ? 300 : 72 }).resize({ height: 160, width: 640, fit: 'inside', withoutEnlargement: !isSvg }).png().toBuffer({ resolveWithObject: true });
  return { name: 'logo.png', bytes: out.data, width: out.info.width, height: out.info.height };
}
export async function noteLogoColours(id, bytes) { const c = await logoColours(bytes); changeProject(id, (d) => { d.logo_colours = c; }); }

/* ---------- step 6: a build ---------- */
export const buildDir = (id, n) => path.join(DATA, 'builds', id, String(n));
export const buildName = (n) => `build-${String(n).padStart(3, '0')}`;
export async function siteInput(id, date = new Date().toISOString()) {
  const p = project(id), set = factsOf(id);
  return { content: contentOf(id), plan: planOf(id), look: lookOf(id), business: set.business, facts: usable(set), schemaType: pack(p.data.pack).schema_type, pictures: await sitePictures(id), logo: await siteLogo(id), date,
    crawlers: p.data.crawlers || { search: 'allow', training: 'allow' }, sender: p.data.sender || (/hosting/i.test(usable(set).get('J2')?.text || 'hosting') ? 'php' : 'buttons'), chat: p.data.chat || (/^Guided/.test(usable(set).get('H5')?.text || '') ? 'guided' : 'none'), legal: p.data.legal_text || null, redirects: p.data.redirects || [] };
}
export async function makeBuild(id, why = '') {
  const input = await siteInput(id), r = await renderSite(input), number = (versions(id, 'build').at(-1)?.version || 0) + 1, dir = buildDir(id, number);
  for (const [n, x] of r.files) { const f = path.join(dir, ...n.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, x); }
  const p = project(id), checks = checkSite(r.files, input.look, input.business.domain);
  addVersion(id, 'build', { number, name: buildName(number), why, pages: r.pages, checks, markers: openMarkers(r.files), date: input.date, content: p.data.current.content, facts: p.data.current.facts, plan: p.data.current.plan, look: p.data.current.look, sender: input.sender, domain: input.business.domain, measured: null, made_from: madeFrom(id) });
  changeProject(id, (d) => { delete d.stale[6]; });
  return buildOf(id);
}
export function buildFiles(id, n) {
  const dir = buildDir(id, n), out = new Map(), walk = (d, base) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(path.join(d, e.name), `${base}${e.name}/`) : out.set(base + e.name, fs.readFileSync(path.join(d, e.name))); };
  if (fs.existsSync(dir)) walk(dir, ''); return out;
}
export async function zip(entries) { const z = new JSZip(); for (const [n, b] of entries) z.file(n, b); return z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }); }
/** Exactly the files that go live. */
export const siteZip = async (id, n) => zip(buildFiles(id, n));
/** For a client without a preview address: links end in index.html, so that it opens straight from a folder. */
export async function previewZip(id, n) {
  const out = new Map();
  for (const [f, b] of buildFiles(id, n)) {
    if (['.htaccess', 'contact.php', 'robots.txt', 'sitemap.xml', 'llms.txt', '404.html'].includes(f)) continue;
    out.set(f, f.endsWith('.html') ? asTest(String(b)).replace(/href="((?:\.\.?\/|[a-z0-9-]+\/)[^":?#]*)([#?][^"]*)?"/g, (m, u, r = '') => (u.endsWith('/') ? `href="${u}index.html${r}"` : m)).replace(/ action="[^"]*"/, ' action="#"') : b);
  }
  out.set('OPEN index.html FIRST.txt', 'Unpack this folder, then open index.html in your browser.\r\nThis is a first version to look at. The enquiry form sends nothing yet.\r\n');
  return zip(out);
}
export const asTest = (h) => h.replace('<form class="enquiry"', '<form data-test class="enquiry"').replace('<div class="said" role="status"></div>', '<div class="said" role="status">Test only. Nothing is sent from this version.</div>');

export function approve(id, what, name, date, build = '') { return addRow(id, 'approval', { what, name, date, build }); }
export const approvals = (id, what) => rows(id, 'approval').filter((r) => !what || r.data.what === what);
export { questionsForClient, saveFile, file };
