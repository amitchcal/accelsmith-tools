// First start, passcode, the list of clients, a new client, settings, a form for a new industry.
import { HOST, PUBLIC_URL } from '../config.mjs';
import { createProject, notes, projects, setSetting, setting } from '../db.mjs';
import { checkPasscode, clearTries, endSession, Fault, guard, hasPasscode, html, list, raw, readForm, redirect, sameText, setPasscode, setupCode, startSession, wrongTry } from '../http.mjs';
import { block, btn, complain, copyBox, day, field, fold, form, link, note, one, page, rupees, say, THEMES, tick } from '../views/ui.mjs';
import { checkPack, composeForm, newPackPrompt, pack, packs, savePack } from '../bank.mjs';
import { STEPS } from '../work.mjs';
import * as W from '../work.mjs';
import { readReply } from '../reply.mjs';
import { saveTemplate, template } from '../prompt.mjs';
import { testLink } from '../audit.mjs';
import { ask, GEMINI_NOTE, PROVIDERS, projectCost, spentThisMonth } from '../auto.mjs';

const text = (v, n = 300) => String(v ?? '').trim().slice(0, n);
const waits = (p) => {
  const s = W.factsOf(p.id), n = p.data.step;
  if (p.data.incoming) return 'Waits for you: look through the new answers';
  if (n <= 1) return 'Waits for you: prepare the form';
  if (n === 2) return 'Waits for the client: fill in the form';
  if (n === 3) { const q = s?.followups.filter((f) => f.state === 'open').length; return q ? `Waits for the client: ${q} open questions` : 'Waits for you: settle the facts'; }
  return { 4: 'Waits for you and the client: approve the plan', 5: 'Waits for you: read the text', 6: 'Waits for the client: approve the first version', 7: 'Waits for you: audit and corrections', 8: p.data.done[8] ? 'This site is handed over' : 'Waits for you: tests by hand' }[n];
};

export function signInPage(ctx) {
  if (!hasPasscode()) return redirect(ctx.res, '/start');
  const to = ctx.req.method === 'GET' ? ctx.url.pathname : '/';
  page(ctx.res, { title: 'Passcode', open: true, main: html`<h1>Your passcode</h1><p class="lead">This side of the app is only for you.</p>${form('/login', html`<input type="hidden" name="to" value="${to}">${field('code', 'Passcode', { type: 'password', need: true, auto: 'current-password' })}${btn('Open')}`)}` }, ctx.req.method === 'GET' ? 200 : 401);
}
export function homeRoutes(r) {
  /* ---------- first start ---------- */
  const start = (res, o = {}, status = 200) => page(res, { title: 'First start', open: true, main: html`<h1>First start</h1><p class="lead">Four short answers, then the app is yours.</p>${o.error ? note('bad', o.error) : ''}${form('/start', html`
${field('setup', 'Setup code', { need: true, hint: 'It stands in the black window in which you started the app, and in the file data\\setup-code.txt. It makes sure that nobody else can claim the app.', value: o.setup || '' })}
${field('code', 'Choose a passcode', { type: 'password', need: true, hint: 'At least 8 characters. Write it down. It is stored in a form that cannot be read back.', auto: 'new-password' })}
${field('again', 'The same passcode again', { type: 'password', need: true, auto: 'new-password' })}
${field('owner_business', 'Name of your business, as clients see it', { need: true, value: o.owner_business ?? setting('owner_business') })}
${field('owner_reply_email', 'Email address to which clients send their answers', { type: 'email', value: o.owner_reply_email ?? setting('owner_reply_email'), hint: 'It is shown in the form. You can change it later.' })}
${btn('Start')}`)}` }, status);
  r.on('GET', '/start', true, ({ res }) => (hasPasscode() ? redirect(res, '/') : (setupCode(), start(res))));
  r.on('POST', '/start', true, async (ctx) => {
    if (hasPasscode()) throw new Fault('The app already has an owner.', 403);
    guard(ctx.address); const { fields: f } = await readForm(ctx.req);
    if (!sameText(text(f.setup), setupCode())) { wrongTry(ctx.address); return start(ctx.res, { ...f, error: 'The setup code is not right.' }, 400); }
    if (f.code !== f.again) return start(ctx.res, { ...f, error: 'The two passcodes differ.' }, 400);
    try { setPasscode(f.code); } catch (e) { return start(ctx.res, { ...f, error: e.message }, 400); }
    setSetting('owner_business', text(f.owner_business, 80) || 'My business'); setSetting('owner_reply_email', text(f.owner_reply_email, 120)); clearTries(ctx.address);
    say('The app is yours now. Start with a new client.'); redirect(ctx.res, '/', { 'Set-Cookie': startSession() });
  });
  r.on('GET', '/login', true, (ctx) => signInPage({ ...ctx, url: new URL('http://x/') }));
  r.on('POST', '/login', true, async (ctx) => {
    guard(ctx.address); const { fields: f } = await readForm(ctx.req);
    if (!checkPasscode(f.code || '')) { wrongTry(ctx.address); throw new Fault('This passcode is not right.', 401); }
    clearTries(ctx.address); redirect(ctx.res, /^\/(?![/\\])/.test(f.to || '') ? f.to : '/', { 'Set-Cookie': startSession() });
  });
  r.on('POST', '/logout', false, (ctx) => redirect(ctx.res, '/login', { 'Set-Cookie': endSession(ctx.req) }));

  /* ---------- the list ---------- */
  r.on('GET', '/', false, ({ res }) => {
    const all = projects(), gone = notes();
    page(res, { title: setting('tool_name'), main: html`<div class="head"><h1>Clients</h1><p class="lead">${all.length ? 'Open a client to go on where you stopped.' : 'From the form to the launch in eight steps. Start with a new client.'}</p><div class="acts">${link('/new', 'New client', '')}</div></div>
${all.length ? html`<ul class="list projects">${all.map((p) => html`<li><a class="go" href="/p/${p.id}/s/${p.data.step}"><span><strong>${p.data.client}</strong><small>${pack(p.data.pack)?.name}${p.data.practice ? '. Practice' : ''}</small></span><span>Step ${p.data.step}: ${STEPS[p.data.step - 1]}<br><small>${waits(p)}</small></span><span><span class="bars" role="img" aria-label="${Object.keys(p.data.done).length} of 8 steps done">${STEPS.map((_, i) => raw(`<i class="${p.data.stale[i + 1] ? 'old' : p.data.done[i + 1] ? 'on' : ''}"></i>`))}</span><small>Changed ${day(p.updated_at)}</small></span></a></li>`)}</ul>` : ''}
${gone.length ? fold('Deleted clients', html`<ul>${gone.map((n) => html`<li>${day(n.at)}: ${n.text}</li>`)}</ul>`) : ''}` });
  });

  /* ---------- step 1 ---------- */
  const clientFields = (d = {}) => html`<div class="row">${field('client', 'Name of the client’s business', { need: true, value: d.client })}${field('pack', 'Industry', { options: packs().map((x) => [x.id, x.name]), value: d.pack || 'SAL' })}</div><div class="row">${field('contact', 'Contact person', { value: d.contact })}${field('phone', 'Phone', { type: 'tel', value: d.phone })}${field('email', 'Email', { type: 'email', value: d.email })}</div><div class="row">${field('pages', 'Agreed number of pages', { type: 'number', value: d.pages ?? 6, hint: 'Privacy and terms are not counted.', more: 'min="1" max="40"' })}${field('rounds', 'Agreed review rounds', { type: 'number', value: d.rounds ?? 2, more: 'min="1" max="10"' })}</div>`;
  const clientData = (f) => { if (!text(f.client)) throw new Fault('Please enter the name of the client.'); if (!pack(f.pack)) throw new Fault('Please choose an industry.'); return { client: text(f.client, 120), pack: f.pack, contact: text(f.contact, 120), phone: text(f.phone, 40), email: text(f.email, 120), pages: Math.min(40, Math.max(1, parseInt(f.pages, 10) || 6)), rounds: Math.min(10, Math.max(1, parseInt(f.rounds, 10) || 2)) }; };
  r.on('GET', '/new', false, ({ res }) => page(res, { title: 'New client', main: html`<div class="head"><p class="eyebrow">Step 1 of 8</p><h1>New client</h1><p class="lead">Who is the website for? The industry decides which questions the client gets.</p></div>${form('/new', html`${clientFields()}${tick('straight', 'Run straight through: make the plan, the text and the site without stopping, if every answer needed is there. You collect the approvals at step 6.')}<div class="acts">${btn('Create and prepare the form')}</div>`)}<p class="small">Your industry is not in the list? <a href="/industry">Make a form for a new industry</a>.</p>` }));
  r.on('POST', '/new', false, async (ctx) => { const { fields: f } = await readForm(ctx.req), p = createProject({ ...clientData(f), straight: f.straight === 'yes', options: { off: [], lines: {}, known: {}, extra: [] } }); redirect(ctx.res, `/p/${p.id}/s/1`); });
  r.clientFields = clientFields; r.clientData = clientData;

  /* ---------- settings ---------- */
  r.on('GET', '/settings', false, ({ res }) => {
    const ai = setting('ai'), t = template(), way = setting('run_way'), addr = setting('audit_tool_address'), miss = !setting('owner_reply_email');
    page(res, { title: 'Settings', main: html`<div class="head"><h1>Settings</h1><p class="lead">Everything here can be changed at any time.</p></div>
${block('Your business', form('/settings/business', html`<div class="row">${field('owner_business', 'Name, as clients see it', { value: setting('owner_business'), need: true })}${field('owner_reply_email', 'Email for the client’s answers', { type: 'email', value: setting('owner_reply_email') })}${field('tool_name', 'Name of this app', { value: setting('tool_name'), need: true })}</div>${miss ? note('warn', 'Without an email address the form cannot say where the client sends the PDF.') : ''}<fieldset class="pick" style="border:0;padding:0"><legend class="label">Colour of the app</legend>${Object.entries(THEMES).map(([k, n]) => html`<label><input type="radio" name="theme" value="${k}"${setting('theme') === k ? raw(' checked') : ''}><b>${n}</b></label>`)}</fieldset>${btn('Save')}`))}
${block('How texts are written', html`<p>The app makes a finished prompt from the client’s answers. You choose who runs it.</p>${form('/settings/way', html`<div class="pick">${[['paste', 'Paste', 'You copy the prompt into the AI chat you already use and paste the reply back. No extra cost.'], ['own', 'Own words', 'No AI. The client’s own sentences are placed under fixed headings. No cost. Needs polish by hand.'], ['automatic', 'Automatic', 'The app sends the prompt itself, with your own paid key. Your account with the AI provider is charged.']].map(([k, n, d]) => html`<label><input type="radio" name="way" value="${k}"${way === k ? raw(' checked') : ''}><b>${n}</b><p class="small">${d}</p></label>`)}</div>${btn('Save this choice')}`)}`)}
${fold('Automatic: provider, key, prices and monthly limit', html`<p>Not needed for Paste or Own words. The key stays in the data folder on this computer and is never shown again.</p>${form('/settings/ai', html`<div class="row">${field('provider', 'Provider', { options: Object.entries(PROVIDERS), value: ai.provider })}${field('model', 'Model', { value: ai.model, place: 'claude-opus-5-6', hint: 'Exactly as the provider writes it.' })}</div>${field('key', 'Key', { type: 'password', hint: ai.key ? 'A key is stored. Leave this empty to keep it.' : 'From your own account with the provider.', auto: 'off' })}<div class="row">${field('price_in', 'Price for 1 million tokens in, US dollars', { value: ai.price_in || '' })}${field('price_out', 'Price for 1 million tokens out, US dollars', { value: ai.price_out || '' })}${field('usd_inr', 'One US dollar in rupees', { value: ai.usd_inr || '' })}${field('monthly_limit_inr', 'Monthly limit in rupees', { value: ai.monthly_limit_inr })}</div><p class="small">Copy the prices from the provider’s price page. The app only uses them to work out the estimate and the limit.</p>${note('calm', `If you use Google’s free key: “${GEMINI_NOTE}” (ai.google.dev/gemini-api/docs/pricing, read 30 December 2026)`)}<div class="acts">${btn('Save')}${ai.key ? html`${btn('Remove the key', 'second', 'name="remove" value="yes"')}` : ''}</div>`)}<p>Used this month: <strong>${rupees(spentThisMonth())}</strong> of ${rupees(ai.monthly_limit_inr)}.</p>${ai.key ? one('/settings/ai-test', 'Test the key (costs a small part of a rupee)') : ''}${projects().some((p) => projectCost(p.id)) ? html`<ul>${projects().filter((p) => projectCost(p.id)).map((p) => html`<li>${p.data.client}: ${rupees(projectCost(p.id))}</li>`)}</ul>` : ''}`)}
${block('Link to the Audit Tool', html`<p>Not needed. Without the link you pass three small files by hand (step 7 shows how). To link the tools once:</p><ol><li>In the Audit Tool, open Settings, press “Create key” and copy the key.</li><li>Paste the address of the Audit Tool and the key here, and press “Save”.</li><li>Press “Test the link”.</li></ol>${form('/settings/link', html`<div class="row">${field('address', 'Address of the Audit Tool', { value: addr, place: 'http://localhost:4320' })}${field('key', 'Key', { type: 'password', hint: setting('audit_tool_key') ? 'A key is stored. Leave this empty to keep it.' : '', auto: 'off' })}</div>${btn('Save')}`)}${addr ? one('/settings/link-test', 'Test the link') : ''}`)}
${fold('Words that are never used on a site', form('/settings/words', html`${field('words', 'One on each line', { rows: 10, value: setting('banned_words').join('\n') })}${btn('Save')}`))}
${fold(`The writing prompt (version ${t.version})`, html`<p>For advanced use. Text in curly brackets is filled in by the app. Every change makes a new version.</p>${form('/settings/template', html`${field('text', 'Template', { rows: 24, value: t.text })}<div class="acts">${btn('Save as a new version')}${t.version > 1 ? btn('Back to the original', 'second', 'name="reset" value="yes"') : ''}</div>`)}`)}
${fold('Change the passcode', form('/settings/passcode', html`${field('old', 'Passcode now', { type: 'password', need: true, auto: 'current-password' })}${field('code', 'New passcode', { type: 'password', need: true, auto: 'new-password' })}${btn('Change')}`))}
${block('Industries', html`<ul>${packs().map((x) => html`<li>${x.name} <span class="ids">${x.id}</span></li>`)}</ul><p>${link('/industry', 'Make a form for a new industry')}</p>`)}
${block('Where your data is', html`<p>Everything is in the folder <code>data</code> beside this app. ${PUBLIC_URL ? `The app is reachable at ${PUBLIC_URL}.` : HOST === '0.0.0.0' ? 'Devices in your Wi-Fi can open the client links and, with the passcode, this side.' : 'Only this computer can open the app.'} To make a copy of it, double-click <code>backup.bat</code>.</p>`)}` });
  });
  const save = (path, fn) => r.on('POST', path, false, async (ctx) => { const { fields: f } = await readForm(ctx.req); try { say((await fn(f, ctx)) || 'Saved.'); } catch (e) { if (e instanceof TypeError) throw e; complain(e.message); } redirect(ctx.res, '/settings'); });
  save('/settings/business', (f) => { if (!text(f.owner_business)) throw new Fault('The name is missing.'); setSetting('owner_business', text(f.owner_business, 80)); setSetting('owner_reply_email', text(f.owner_reply_email, 120)); setSetting('tool_name', text(f.tool_name, 60) || 'Site Builder'); if (THEMES[f.theme]) setSetting('theme', f.theme); });
  save('/settings/way', (f) => { if (!['paste', 'own', 'automatic'].includes(f.way)) throw new Fault('Please choose one way.'); setSetting('run_way', f.way); });
  save('/settings/ai', (f) => { const old = setting('ai'), n = (v) => Math.max(0, Number(String(v).replace(/[, ₹$]/g, '')) || 0); if (f.remove === 'yes') { setSetting('ai', { ...old, key: '' }); return 'The key has been removed.'; } setSetting('ai', { ...old, provider: PROVIDERS[f.provider] ? f.provider : 'anthropic', model: text(f.model, 100), key: text(f.key, 300) || old.key, price_in: n(f.price_in), price_out: n(f.price_out), usd_inr: n(f.usd_inr), monthly_limit_inr: n(f.monthly_limit_inr) }); });
  save('/settings/ai-test', async () => { const x = await ask([{ role: 'user', content: 'Return {"ok":true} and nothing else.' }]); return /ok/.test(x.text) ? 'The key works.' : 'The provider answered, but not as expected. Please check the model name.'; });
  save('/settings/link', (f) => { const a = text(f.address, 200).replace(/\/+$/, ''); if (a && !/^https?:\/\/[^\s/]+$/.test(a)) throw new Fault('The address must begin with http:// or https:// and end after the name, for example http://localhost:4320.'); setSetting('audit_tool_address', a); if (text(f.key)) setSetting('audit_tool_key', text(f.key)); if (!a) setSetting('audit_tool_key', ''); });
  save('/settings/link-test', () => testLink());
  save('/settings/words', (f) => { setSetting('banned_words', [...new Set(String(f.words || '').split('\n').map((x) => x.trim().toLowerCase()).filter(Boolean))]); });
  save('/settings/template', (f) => { if (f.reset === 'yes') { const first = (setting('template_history') || [])[0]; if (first) saveTemplate(first.text); return 'The original text is in use again.'; } saveTemplate(String(f.text).replace(/\r/g, '')); });
  save('/settings/passcode', (f) => { if (!checkPasscode(f.old || '')) throw new Fault('The passcode you typed as “now” is not right.'); setPasscode(f.code); return 'The passcode has been changed.'; });

  /* ---------- a form for a new industry (WB-0109) ---------- */
  const industry = (res, o = {}) => page(res, { title: 'A form for a new industry', main: html`<div class="head"><h1>A form for a new industry</h1><p class="lead">Type the industry, let your AI chat write the questions, and approve them here.</p></div>
${o.faults ? note('bad', 'The reply cannot be used yet. Paste these points into the same chat and bring the new reply back.', o.faults) : ''}
${block('1. Name the industry', form('/industry/prompt', html`${field('industry', 'Industry', { value: o.industry, need: true, place: 'driving school' })}${btn(o.prompt ? 'Make the prompt again' : 'Make the prompt')}`))}
${o.prompt ? block('2. Copy the prompt into your AI chat', html`${copyBox('Copy prompt', o.prompt)}`) : ''}${o.prompt || o.reply ? block('3. Paste the reply', form('/industry/check', html`<input type="hidden" name="industry" value="${o.industry}">${field('reply', 'The whole reply', { rows: 8, need: true, value: o.reply })}${btn('Check reply')}`)) : ''}` });
  r.on('GET', '/industry', false, ({ res }) => industry(res));
  r.on('POST', '/industry/prompt', false, async (ctx) => { const { fields: f } = await readForm(ctx.req), t = text(f.industry, 80); industry(ctx.res, { industry: t, prompt: newPackPrompt(t) }); });
  r.on('POST', '/industry/check', false, async (ctx) => {
    const { fields: f } = await readForm(ctx.req), t = text(f.industry, 80); let p; try { p = readReply(f.reply); } catch (e) { return industry(ctx.res, { industry: t, prompt: newPackPrompt(t), reply: f.reply, faults: [e.message] }); }
    const faults = checkPack(p); if (faults.length) return industry(ctx.res, { industry: t, prompt: newPackPrompt(t), reply: f.reply, faults });
    setSetting('pack_waiting', p);
    page(ctx.res, { title: `Form for ${p.name}`, main: html`<div class="head"><h1>${p.name}</h1><p class="lead">Read the questions. Nothing is saved until you approve them.</p></div>${block('Questions', html`<ol>${p.questions.map((q) => html`<li><span class="ids">${q.id}</span> ${q.label}${q.must ? ' (essential)' : ''}${q.hint ? html`<br><span class="small">${q.hint}</span>` : ''}${list(q.opts).length ? html`<br><span class="small">Choices: ${q.opts.join(', ')}</span>` : ''}${q.fields ? html`<br><span class="small">Fields: ${q.fields.map((x) => x.label).join(', ')}</span>` : ''}</li>`)}</ol>`)}${Object.keys(p.core_changes).length ? block('Other wording for general questions', html`<ul>${Object.entries(p.core_changes).map(([k, v]) => html`<li><span class="ids">${k}</span> ${v.label || v.hint || v.nudge}</li>`)}</ul>`) : ''}${block('The client must confirm before launch', html`<ul>${p.client_must_confirm.map((x) => html`<li>${x}</li>`)}</ul>`)}${p.legal_note ? block('Rules on advertising', html`<p>${p.legal_note}</p><p class="small">Source named by the AI: ${p.legal_source || 'none'}. Please check it yourself.</p>`) : ''}<div class="acts">${one('/industry/save', 'Approve and save this form', {}, '')}${link('/industry', 'Start again')}</div>` });
  });
  r.on('POST', '/industry/save', false, (ctx) => { const p = setting('pack_waiting'); if (!p) throw new Fault('There is no form waiting for approval.'); savePack(p); setSetting('pack_waiting', null); composeForm(p.id); say(`The form for “${p.name}” is ready. Choose it when you add a client.`); redirect(ctx.res, '/new'); });

}
