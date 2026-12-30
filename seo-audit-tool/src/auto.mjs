// The way "Automatic": the server sends the prompt to an AI provider with the owner's own key. Off at the start .
// Before a run the screen shows an estimate in rupees, and the monthly limit is checked here.
import { addRecord, db, setting } from './db.mjs';

export const PROVIDERS = { anthropic: 'Anthropic (Claude)', gemini: 'Google (Gemini)' };
export const GEMINI_NOTE = 'Google says that content sent on its free plan is used to improve its products. Page texts of a public website are public anyway. Do not use the free plan for a site that is not online yet.';
const OUTPUT = 9000; // what a run usually writes, thinking included
const tokens = (t) => Math.ceil(t.length / 3.4);
const price = (ai, tin, tout) => ((tin * ai.price_in + tout * ai.price_out) / 1e6) * ai.usd_inr;

export const ready = (ai = setting('ai')) => { const miss = []; if (!ai.key) miss.push('the key'); if (!ai.model) miss.push('the model'); if (!(ai.price_in > 0 && ai.price_out > 0 && ai.usd_inr > 0)) miss.push('the prices and the dollar rate'); return miss; };
export const estimate = (prompt) => price(setting('ai'), tokens(prompt), OUTPUT);
export function spentThisMonth() {
  const from = new Date(Date.now() + 330 * 60e3); const start = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1) - 330 * 60e3).toISOString();
  return db.prepare("SELECT data FROM record WHERE kind='cost' AND at>=?").all(start).reduce((n, r) => n + (JSON.parse(r.data).inr || 0), 0) + (setting('cost_of_deleted')?.month === from.toISOString().slice(0, 7) ? setting('cost_of_deleted').inr : 0);
}
export const siteCost = (id) => db.prepare("SELECT data FROM record WHERE kind='cost' AND site_id=?").all(id).reduce((n, r) => n + (JSON.parse(r.data).inr || 0), 0);

/** messages = [{role, content}]. Returns { text, tin, tout }. Every failure comes back as one plain sentence. */
export async function ask(messages, ai = setting('ai')) {
  if (ai.provider === 'gemini') {
    let r, j;
    try {
      r = await fetch(`${ai.base_url || 'https://generativelanguage.googleapis.com'}/v1beta/models/${encodeURIComponent(ai.model)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': ai.key }, signal: AbortSignal.timeout(9 * 60e3),
        body: JSON.stringify({ contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })), generationConfig: { responseMimeType: 'application/json' } }) });
      j = await r.json();
    } catch { throw new Error('Google does not answer. Please check the internet connection and try again.'); }
    if (!r.ok) throw new Error(plain(r.status, 'Google', j?.error?.message));
    const c = j.candidates?.[0], text = (c?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join(''), u = j.usageMetadata || {};
    if (!text) throw new Error('Google sent no text back. Please try again, or use the way Paste.');
    return { text, tin: u.promptTokenCount || 0, tout: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0) };
  }
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: ai.key, authToken: null, /* only the key from Settings, never another sign-in on this computer */ ...(ai.base_url ? { baseURL: ai.base_url } : {}) });
  try {
    // "fallbacks": if a safety filter stops a harmless text by mistake, the provider finishes it with another model.
    const m = await client.beta.messages.stream({ model: ai.model, max_tokens: 64000, thinking: { type: 'adaptive' }, output_config: { effort: 'medium' }, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', messages }).finalMessage();
    if (m.stop_reason === 'refusal') throw new Error('The AI declined to judge this text. Please use the way Paste.');
    const u = m.usage, text = m.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    if (!text) throw new Error('The AI sent no text back. Please try again.');
    return { text, tin: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0), tout: u.output_tokens || 0 };
  } catch (e) {
    if (e instanceof Anthropic.APIConnectionError) throw new Error('Anthropic does not answer. Please check the internet connection and try again.');
    if (e instanceof Anthropic.APIError) throw new Error(plain(e.status, 'Anthropic', e.message));
    throw e;
  }
}
const plain = (s, who, detail = '') => ({ 401: `${who} does not accept the key. Please check it in Settings.`, 403: `${who} does not allow this with your key. Please check it in Settings.`, 404: `${who} does not know this model. Please check the name in Settings.`, 429: `${who} says there were too many requests, or the balance is used up. Please wait a minute, or look at your account there.` }[s] || `${who} answered with an error (${s}). ${String(detail).replace(/\s+/g, ' ').slice(0, 200)}`);

export const overLimit = (prompt) => { const ai = setting('ai'), guess = estimate(prompt), spent = spentThisMonth(); return spent + guess > ai.monthly_limit_inr ? `This run would go over your monthly limit of ₹${ai.monthly_limit_inr}. Used so far: ₹${spent.toFixed(2)}. This run: about ₹${guess.toFixed(2)}. Raise the limit in Settings, or use the way Paste.` : ''; };
/** One call with the limit before it and the cost after it. */
export async function paidCall(siteId, run, messages) {
  const ai = setting('ai'), miss = ready(ai); if (miss.length) throw new Error(`Please enter ${miss.join(', ')} in Settings first.`);
  const over = overLimit(messages.map((m) => m.content).join('')); if (over) throw new Error(over);
  const r = await ask(messages, ai);
  addRecord(siteId, run, 'cost', { model: ai.model, tokens_in: r.tin, tokens_out: r.tout, inr: Math.round(price(ai, r.tin, r.tout) * 100) / 100 }); return r.text;
}
