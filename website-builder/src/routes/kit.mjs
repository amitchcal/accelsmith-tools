// Shared by the eight steps: finding the project, acting on a form, and the panel that runs a prompt in one of three ways.
import { project, setting } from '../db.mjs';
import { Fault, html, raw, readForm, redirect } from '../http.mjs';
import { complain, copyBox, field, fold, form, note, one, btn, rupees, say } from '../views/ui.mjs';
import * as W from '../work.mjs';
import { estimate, GEMINI_NOTE, job, ready, spentThisMonth } from '../auto.mjs';
import { TASKS } from '../flow.mjs';

export const find = (id) => { const p = project(id); if (!p) throw new Fault('This client does not exist (any more).', 404); return p; };
export const text = (v, n = 20000) => String(v ?? '').replace(/\r/g, '').trim().slice(0, n);
/** An action of one project. fn returns { say, list, to } or nothing. A mistake is shown on the page the owner came from. */
export function actions(r) {
  return (path, fn) => r.on('POST', `/p/:id/${path}`, false, async (ctx) => {
    const p = find(ctx.params.id), got = await readForm(ctx.req);
    const from = (() => { try { const u = new URL(ctx.req.headers.referer); return u.host === ctx.req.headers.host ? u.pathname + u.search : ''; } catch { return ''; } })() || `/p/${p.id}/s/${p.data.step}`;
    let to = from;
    try { const o = (await fn({ p, id: p.id, f: got.fields, files: got.files, ctx, from })) || {}; if (ctx.res.headersSent) return; if (o.bad) complain(o.bad, o.list); else if (o.say) say(o.say, o.list); to = o.to || from; } catch (e) {
      if (e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError) { console.error(e); complain('This did not work, because of a fault in the app. Your data has not been changed.'); } else complain(e.message, e.blockers?.map((b) => b.what) || []);
    }
    redirect(ctx.res, to);
  });
}

const FIVE = ['Press *Copy prompt*.', 'Open your AI chat in a new conversation and paste. Send it.', 'Wait until the reply is complete. If it stops part way, write “continue from where you stopped, JSON only”.', 'Copy the whole reply and paste it into the box here. Press *Check reply*.', 'If the app lists faults, press *Copy correction*, paste that into the same conversation, and bring the new reply back.'];
const strong = (t) => t.split('*').map((x, i) => (i % 2 ? html`<strong>${x}</strong>` : x));
/** o: { prompt, post, own (label or null), run, hidden } */
export function runPanel(p, task, way, o) {
  const run = o.run !== undefined ? o.run : p.data.run?.[task], j = job(p.id), here = o.here, post = o.post || `/p/${p.id}/reply/${task}`;
  if (j?.state === 'running') return html`<div class="note plain"><p data-watch="/p/${p.id}/job" role="status">${j.text}</p><p class="small">This can take a few minutes. You may leave this page.</p></div>`;
  const ways = [['paste', 'Paste'], ['automatic', 'Automatic'], ...(o.own ? [['own', 'Own words']] : [])].filter(([k]) => k !== way);
  const faults = run?.faults?.length ? html`<div class="note bad" role="alert"><p>${run.faults.length === 1 ? 'One fault was found.' : `${run.faults.length} faults were found.`} Nothing you pasted is lost.</p><ul>${run.faults.slice(0, 40).map((f) => html`<li>${typeof f === 'string' ? f : `${f.page}, ${f.section}: ${f.message}`}</li>`)}</ul></div>${copyBox('Copy correction', run.correction, { rows: 5 })}` : '';
  const main = way === 'paste' ? html`${faults}<ol>${FIVE.map((t) => html`<li>${strong(t)}</li>`)}</ol>${copyBox('Copy prompt', o.prompt, { rows: 5 })}
${form(post, html`${o.hidden || ''}${field('reply', 'Reply from the AI chat', { rows: 8, need: true, value: run?.text || '' })}${btn('Check reply')}`)}`
    : way === 'automatic' ? auto(p, task, o, run, faults, post)
      : html`<p>${o.ownText || ''}</p>${one(`/p/${p.id}/own`, o.own, {}, '')}`;
  return html`<div class="run">${main}<p class="small">Another way for this time: ${ways.map(([k, n], i) => html`${i ? ', ' : ''}<a href="${here}?way=${k}#run">${n}</a>`)}. The usual way is set in <a href="/settings">Settings</a>.</p></div>`;
}
function auto(p, task, o, run, faults, post) {
  const miss = ready(), ai = setting('ai'), j = job(p.id), path = o.autoPost || `/p/${p.id}/auto/${task}`;
  if (miss.length) return note('warn', `Automatic is not set up yet. Please enter ${miss.join(', ')} in Settings, or use Paste.`);
  return html`${ai.provider === 'gemini' ? note('warn', GEMINI_NOTE) : ''}${j?.state === 'failed' ? note('bad', j.error) : ''}${faults}
<p>This run costs about <strong>${rupees(estimate(task, o.prompt))}</strong> on your account with the AI provider. Used this month: ${rupees(spentThisMonth())} of ${rupees(ai.monthly_limit_inr)}.</p>
<div class="acts">${form(path, html`${o.hidden || ''}${btn('Run it now')}`, { cls: 'inline' })}${run?.faults?.length && !o.autoPost ? form(path, html`<input type="hidden" name="correct" value="yes">${btn('Run it again with the correction', 'second')}`, { cls: 'inline' }) : ''}</div>${fold('Look at the prompt first', copyBox('Copy prompt', o.prompt, { rows: 12 }))}`;
}
export const wayOf = (q, own = true) => { const w = q.get('way'); return ['paste', 'automatic', ...(own ? ['own'] : [])].includes(w) ? w : (setting('run_way') === 'own' && !own ? 'paste' : setting('run_way')); };
/** The four digits of a source, opened to the client's own words. */
export function sourceOf(use, form0, ids) {
  return ids.map((i) => { const f = use.get(i.split('.')[0]); return html`<details><summary><span class="ids">${i}</span> ${f?.label || 'No usable answer'}</summary><p class="quote">${f?.text || (f?.draft ? 'The client asked us to draft this.' : 'No usable answer')}</p></details>`; });
}
export { W, TASKS, raw };
