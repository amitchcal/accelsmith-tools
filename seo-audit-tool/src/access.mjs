// Two kinds of checks: of a site the owner of this app has access to, and of a site that belongs to somebody else ("from outside").
// From outside, only public information is used. What needs the site's owner is not guessed: it stays out of the scores and becomes a point for the owner.
import fs from 'node:fs';
import path from 'node:path';
import { ASSETS } from './config.mjs';
import { HANDS, checkById } from './checks-data.mjs';

export const isOutside = (a) => a?.data.access === 'outside';
export const NOT_OUTSIDE = 'Not checked from outside';
const WISH = { 'GEO-ACCESS-AI-SEARCH-BOTS': ['search', 'AI search and answer services'], 'GEO-ACCESS-AI-TRAINING-BOTS': ['training', 'AI companies that collect texts for training'] };

/** Findings that only the owner can settle lose their verdict. What was seen stays as proof. */
export function settleOutside(f, d) {
  if (d.access !== 'outside') return f;
  if (f.id === 'GEO-ACCESS-FIREWALL' && !d.consent) return { ...f, status: 'not_assessed', severity: 'none', evidence: [], pages: [], page_count: 0, share: 0, reason: `${NOT_OUTSIDE}: for this the app would have to use the names of AI crawlers, and the owner has not agreed to that.` };
  const w = WISH[f.id]; if (w && d.wish?.[w[0]] === 'ask' && ['fail', 'warn'].includes(f.status)) return { ...f, status: 'not_assessed', severity: 'none', pages: [], page_count: 0, share: 0, reason: `${NOT_OUTSIDE}: robots.txt keeps ${w[1]} out. Only the owner can say whether that is wished.` };
  return f;
}
export const leftToOwner = (f) => f.status === 'not_assessed' && String(f.reason).startsWith(NOT_OUTSIDE);

/** Every check reads public pages. Two need the owner's word. */
export const toCheck = (id) => (id === 'GEO-ACCESS-FIREWALL' ? 'The owner’s consent, if the site is not yours. No password.' : WISH[id] ? 'None to see it. Only the owner can say whether it is wished.' : 'None. The public pages are enough.');
const PLACES = [[/ROBOTS|SITEMAP|AI-SEARCH|AI-TRAINING|LLMSTXT/, 'the files at the top of the website, such as robots.txt'], [/HTTPS|HSTS|REDIRECT-CHAINS|TEMP-REDIRECTS|FIREWALL|CRAWL-STATUS|SOFT404|META-REFRESH|CWV/, 'the settings of the web host'], [/TITLE|DESC-|ALT$|CONTENT|ANSWER|FORMAT|CLARITY|CITE|CLAIM|NAP|FRESH|DUPLICATES|READABILITY|ENTITY-NAME|SAMEAS/, 'the place where the pages are edited']];
export const toCorrect = (id) => (checkById.get(id).route === 'none' ? 'Nothing has to be corrected.' : `The owner, or whoever looks after the site. It is done in ${PLACES.find(([re]) => re.test(id))?.[1] || 'the page code or the theme of the website'}.`);

/* ---------- tests by hand: which part needs the owner ---------- */
const PART = {
  'AM-11': { from: ['3. If you have the owner\'s permission, send one enquiry with the word TEST, and ask whether it arrived.\n', ', and the enquiry arrives. The app itself never sends a form.'], to: ['', '. Send no enquiry through a form that is not yours.'], owner: 'Send one enquiry through your own form with the word TEST, and see whether it arrives.' },
  'AM-12': { cut: /2\. If you have access[\s\S]*?\n3\. Open "Sitemaps"[^\n]*\n/, from: [' *If a page is missing for more than four weeks:* use "Request indexing" on that page.'], to: [' The search shows a part only, so a page that is missing here may still be listed.'], owner: 'Open Google Search Console, which is free. Under “Pages” you see which pages Google lists and why others are left out. Under “Sitemaps” you see whether the list of your pages was read.' },
  'AM-13': { from: ['*If not:* decide which one is right, and correct the others. Only the business owner can change the Google entry.'], to: ['*If not:* note what differs. Do not decide which one is right.'], owner: 'Compare name, address, phone and hours on Google Maps, Facebook and other directories with your site. Only you can say which is right, and only you can change your Google entry.', local: true },
  'AM-06': { from: [' Give that to the builder.'], to: [' Write it into the note. It goes into the report.'] }, 'AM-07': { from: ['send this result to the person who looks after the site and ask them to correct it: every form'], to: ['press “To correct”. It goes into the report: every form'] },
};
export const handOutside = (id) => { const h = HANDS.find((x) => x.id === id), p = PART[id]; if (!p) return h.body; let t = p.cut ? h.body.replace(p.cut, '') : h.body; p.from.forEach((x, i) => { t = t.replace(x, () => p.to[i]); }); return t; };
export const ownerPart = (id) => PART[id]?.owner || '';
const HAND_ACCESS = { 'AM-11': 'Steps 1 and 2 need no access. Step 3 needs the owner.', 'AM-12': 'Step 1 needs no access. Steps 2 and 3 need the owner’s Search Console.', 'AM-13': 'No access is needed to compare. Only the owner can correct.', 'AM-05': 'No access is needed to look. Only the owner’s side can clear a copy.', 'AM-04': 'No access is needed. The corrections are made by whoever looks after the site.' };
export const handAccess = (id) => HAND_ACCESS[id] || 'No access is needed.';

/* ---------- for the report ---------- */
/** What only the owner can do or confirm. Nothing here is a finding. */
export function ownerPoints(a, open) {
  const d = a.data, q = d.request, out = [], by = (id) => d.findings.find((f) => f.id === id), wish = ['GEO-ACCESS-AI-SEARCH-BOTS', 'GEO-ACCESS-AI-TRAINING-BOTS'].map(by).filter((f) => f && leftToOwner(f));
  for (const f of wish) out.push([f.id.includes('SEARCH') ? 'Should AI search tools find you?' : 'May AI companies use your texts for training?', `Today a file on your site (robots.txt) keeps some of them out. ${f.evidence.slice(0, 3).map((e) => e.detail).join('. ')}. If you decided that, nothing has to be done. If not, ask whoever looks after the site to change it.`]);
  if (!wish.length && (d.wish?.search === 'ask' || d.wish?.training === 'ask') && d.model.state !== 'failed' && d.model.robots) out.push(['Are AI tools welcome?', 'We found no rule on your site that keeps AI search or AI training out. If you do not want one of them to read your texts, tell whoever looks after the site.']);
  if (leftToOwner(by('GEO-ACCESS-FIREWALL'))) out.push(['Does your web host turn AI tools away?', 'Some hosts block them without telling you. Ask your host: “Do you block GPTBot, OAI-SearchBot, ClaudeBot or PerplexityBot?” We did not test this, because it needs your consent.']);
  if (q.search_phrases.length || q.questions.length) out.push(['Do your customers search like this?', `We chose these words ourselves: ${[...q.search_phrases, ...q.questions].map((x) => `“${x}”`).join(', ')}. Tell us if your customers say it in another way.`]);
  const facts = open.filter((f) => ['client', 'owner'].includes(f.route) && f.severity !== 'info' && !wish.includes(f)); if (facts.length) out.push(['Which facts are right?', `For these points of the report a fact, a picture or a decision is needed that only you have: ${facts.map((f) => plain(f.id).title).join('; ')}.`]);
  for (const id of ['AM-12', 'AM-11', 'AM-13']) if (q.environment === 'live' && (!PART[id].local || q.local_business)) out.push([{ 'AM-12': 'What does Google say about your pages?', 'AM-11': 'Do enquiries arrive?', 'AM-13': 'Is your entry on Google Maps right?' }[id], PART[id].owner]);
  return out;
}
export function cannotShow(a) {
  const d = a.data, m = d.model, closed = m.closed || 0, l = ['How many people visit the site, where they come from and what they search for. That stands in your own statistics.', 'Which pages Google really lists, and why others are missing. Only your Google Search Console shows that. A public search shows a part.', 'Whether enquiries, calls and orders reach you.', 'What stands behind a sign-in, and how safe the server, the backups and the passwords are.', 'Whether the facts on the site are true. We can only see where they disagree.', 'Whether the site will appear higher in search or be named by AI assistants. Nobody can promise that.'];
  l.splice(4, 0, `Text that appears only after a script has run. We read the pages as most AI tools do, without running scripts.`);
  if (closed) l.unshift(`${closed} ${closed === 1 ? 'page that a file on your site closes' : 'pages that a file on your site closes'} to tools like ours. We respected that and did not open ${closed === 1 ? 'it' : 'them'}.`); if (m.beyond) l.unshift(`${m.beyond} further ${m.beyond === 1 ? 'page' : 'pages'}. We read at most ${m.page_limit}.`);
  const cwv = d.findings.find((f) => f.id === 'SEO-TECH-CWV'); if (cwv?.status === 'not_assessed') l.push('How fast the site is for real visitors. It was not measured in this check.'); return l;
}

/* ---------- plain words for a reader who never used the app ---------- */
const WORDS = JSON.parse(fs.readFileSync(path.join(ASSETS, 'data', 'plain-words.json'), 'utf8'));
export const plain = (id) => ({ title: WORDS[id].title, fix: WORDS[id].fix || '' });
