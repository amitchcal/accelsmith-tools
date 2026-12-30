// The writing prompt: one template, four tasks (facts, plan, content, section).
import fs from 'node:fs';
import path from 'node:path';
import { ASSETS } from './config.mjs';
import { setting, setSetting } from './db.mjs';
import { pack } from './bank.mjs';
import { usable, textOf } from './facts.mjs';
import { lookList } from './look.mjs';

const read = (n) => fs.readFileSync(path.join(ASSETS, 'data', n), 'utf8').trim();
export const template = () => setting('template') || { version: 1, text: read('writing-prompt.txt') };
export function saveTemplate(text) {
  for (const need of ['{facts}', '{site_content_format}']) if (!text.includes(need)) throw new Error(`The template must keep ${need}.`);
  const old = template();
  setSetting('template_history', [...(setting('template_history') || []), old].slice(-20));
  setSetting('template', { version: old.version + 1, text });
}

/**
 * task: facts | plan | content | section. p: project, set: facts, form: the composed form
 * more: { plan, oldText, change, files, look }
 */
export function buildPrompt(task, { p, set, form, plan = null, oldText = null, change = null, files = [], look = null }) {
  const pk = pack(p.data.pack), use = task === 'facts' ? null : usable(set), banned = setting('banned_words');
  // For the reading task the answers go in as they came, because finding faults in them is the task.
  const facts = task === 'facts'
    ? set.facts.filter((f) => f.status !== 'missing').map((f) => line(f.id, f.label, f.status, textOfRaw(f))).join('\n')
    : [...use.values()].filter((f) => f.text || f.draft).map((f) => line(f.id, f.label, f.status, f.text || '(the client asks you to draft this)')).join('\n');
  const get = (id) => use?.get(id)?.text || set.facts.find((f) => f.id === id && f.status !== 'missing')?.value || '';
  const missing = set.facts.filter((f) => f.status === 'missing' && !use?.has(f.id)).map((f) => f.id);
  const okFiles = files.filter((f) => f.data.use !== false);
  const vals = {
    'facts | plan | content | section': task,
    language: 'Indian English (en-IN)',
    banned_words: banned.join(', '),
    site_content_format: read('site-content-format.txt'),
    'client name, industry, place, language': `${p.data.client}, ${pk.name}, ${set.business?.city || get('A6') || 'place not given'}, Indian English`,
    facts,
    'file name, what it shows, permission': okFiles.length ? okFiles.map((f) => `${f.name}: ${f.data.shows || 'not described'}${f.data.who ? `, shows ${f.data.who}` : ''}, permission ${f.data.permission === 'yes' ? 'yes' : 'no, do not use'}`).join('\n') : 'none',
    'the word list confirmed in step 3': set.not_say.join(', ') || 'none',
    'answers C6, H6, J6 and D2, and client_must_confirm of the pack': [['C6', 'What the client does not do'], ['H6', 'Must never be said'], ['J6', 'Must not be revealed'], ['D2', 'Former employers']].map(([id, t]) => `${t}: ${get(id) || (id === 'D2' ? 'not answered, so do not mention former employers' : 'nothing named')}`).join('\n') + `\nThe client must confirm before launch: ${pk.client_must_confirm.join('; ')}`,
    'F1, F2, suggested_pages, agreed number': `Wanted: ${get('F1') || 'not said'}. Arrangement: ${get('F2') || 'not said'}. Usual for this trade: ${pk.suggested_pages.join(', ')}. Agreed number of pages: ${p.data.pages || 'not fixed'} (privacy and terms are not counted; code writes those two). /about/ and /contact/ must exist under these addresses. A page that would have under 200 words is merged into another.`,
    'list of colour sets, font pairs, hero and section layouts in the app': lookList(look?.client_colours),
    'empty for TASK plan': plan ? JSON.stringify(plan) : 'none',
    'only for TASK section: page, section, what to change and why': change || 'none',
  };
  let out = template().text;
  out = out.replace('{only for TASK section}', () => (oldText ? JSON.stringify(oldText) : 'none'));
  for (const [k, v] of Object.entries(vals)) out = out.split(`{${k}}`).join(v);
  if (task !== 'facts' && missing.length) out += `\nQUESTIONS WITHOUT AN ANSWER: ${missing.join(', ')}. Do not guess what they might say.`;
  if (task === 'facts') out += '\nFor "conflicts" use this form: [{"ids":["A4","E2"],"quotes":["exact words from A4","exact words from E2"],"proposal":"..."}]. Copy every quote letter by letter from FACTS.';
  if (task === 'plan') out += `\nGive "look" with colour_set, font_pair and hero from LOOKS TO CHOOSE FROM, and "idea" in one line${pk.picture_ideas?.length ? ` (ideas for this trade: ${pk.picture_ideas.join('; ')})` : ''}.`;
  if (task === 'content') out += '\nWrite no section of the type "legal" and no privacy or terms page. Prices: name the date on which the client set them in the same section. For a person or a branch use one item each. Pictures: put the exact file name of a permitted file in "picture", or leave it empty.';
  if (task === 'section') out += '\nReturn {"pages":[{"address":"...", "sections":[the one section in the same form, with the same id]}]}. If CHANGE is about the title, description, headline, h1 or phrase, return the page with those fields and an empty list of sections.';
  return out;
}
const line = (id, label, status, text) => `${id} | ${label} | ${status} | ${String(text).replace(/\n/g, ' // ')}`;
const textOfRaw = (f) => textOf(null, f.value, f.note) || (f.wishes_draft ? '(the client asks you to draft this)' : '');
