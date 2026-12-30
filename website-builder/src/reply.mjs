// Reads the reply that comes back from an AI chat: text around it, code marks, or several parts.
export class ReplyError extends Error {}

/** All complete top-level JSON objects in a text. Braces inside quoted text are respected. */
function objects(t) {
  const out = []; let depth = 0, start = -1, str = false, esc = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; }
    if (c === '"' && depth) str = true;
    else if (c === '{') { if (!depth++) start = i; } else if (c === '}' && depth) { if (!--depth) { out.push(t.slice(start, i + 1)); start = -1; } }
  }
  return { list: out, open: depth > 0 ? t.slice(start) : '' };
}
const parse = (s) => { try { return JSON.parse(s); } catch { try { return JSON.parse(s.replace(/,\s*([}\]])/g, '$1')); } catch { return null; } } };

export function readReply(text) {
  if (!String(text || '').trim()) throw new ReplyError('The box is empty. Copy the whole reply and paste it here.');
  const clean = String(text).replace(/\r/g, '').replace(/^\s*```[a-z]*\s*$/gim, '').replace(/[\u200b\ufeff]/g, '');
  let { list, open } = objects(clean);
  let found = list.map(parse).filter((x) => x && typeof x === 'object');
  if (!found.length || open) {
    // a reply that broke off and was continued: join the pieces without the line between them
    const start = clean.indexOf('{');
    if (start < 0) throw new ReplyError('There is no JSON in this reply. Ask the chat: "Return the JSON object only."');
    const joined = clean.slice(start).split(/\n(?:continue[^\n]*|continuing[^\n]*|here (?:is|are)[^\n]*)\n/i).join('');
    const tries = [joined, joined.replace(/\n+/g, '\n'), joined.replace(/\n/g, '')].map((s) => objects(s)).flatMap((o) => o.list.map(parse)).filter(Boolean);
    if (tries.length && tries.some((x) => x.pages || x.conflicts || x.headlines || x.follow_ups)) found = tries;
    else if (open || !found.length) throw new ReplyError('The reply is not complete. In the same chat, write: "continue from where you stopped, JSON only". Then paste both parts here, one after the other.');
  }
  // several parts: pages are joined by their address, lists are added up
  return found.reduce((a, b) => {
    for (const [k, v] of Object.entries(b)) {
      if (k === 'pages' && Array.isArray(v)) { a.pages ||= []; for (const p of v) { const i = a.pages.findIndex((x) => x.address === p?.address); if (i < 0) a.pages.push(p); else a.pages[i] = p; } } else if (Array.isArray(v) && Array.isArray(a[k])) a[k] = [...a[k], ...v.filter((x) => !a[k].some((y) => JSON.stringify(y) === JSON.stringify(x)))];
      else a[k] = v;
    }
    return a;
  }, {});
}

/* ---------- bringing plan and content into the right form ---------- */
export const SECTION_TYPES = ['hero', 'text', 'services', 'price_list', 'steps', 'people', 'proof', 'training', 'faq', 'gallery', 'projects', 'branches', 'menu', 'offers', 'areas', 'documents', 'contact', 'call_to_action', 'legal'];
export const ACTIONS = ['form', 'call', 'whatsapp', 'meeting', 'email'];
export const address = (a) => { const s = `/${String(a || '').toLowerCase().trim().replace(/^https?:\/\/[^/]+/, '').replace(/\.html?$/, '').replace(/[^a-z0-9/-]+/g, '-').replace(/^\/+|\/+$/g, '')}/`.replace(/\/{2,}/g, '/'); return s === '/home/' || s === '/index/' ? '/' : s; };
const str = (v) => (v == null ? '' : typeof v === 'object' ? '' : String(v).trim());
const arr = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);
export const ids = (v) => [...new Set(arr(v).flatMap((x) => String(x).split(/[,;\s]+/)).map((x) => x.replace(/[[\]]/g, '')).filter((x) => /^[A-Z]{1,3}\d{1,3}(\.\w+)*$/.test(x)))];

export function shapePlan(r) {
  const faults = [];
  if (!arr(r.pages).length) faults.push('The plan has no pages.');
  const plan = {
    headlines: arr(r.headlines).slice(0, 3).map((h) => ({ headline: str(h.headline), support: str(h.support), reason: str(h.reason), source: ids(h.source) })),
    look: { colour_set: str(r.look?.colour_set), font_pair: str(r.look?.font_pair), hero: str(r.look?.hero), idea: str(r.look?.idea), reason: str(r.look?.reason) },
    pages: arr(r.pages).map((p) => ({ address: address(p.address), name: str(p.name), purpose: str(p.purpose), phrase: str(p.phrase), next_action: ACTIONS.includes(p.next_action) ? p.next_action : '',
      sections: arr(p.sections).map((s) => ({ type: str(s.type), source: ids(s.source), heading: str(s.heading) })) })),
    merged: arr(r.merged), later: arr(r.later),
  };
  for (const p of plan.pages) for (const s of p.sections) if (!SECTION_TYPES.includes(s.type)) faults.push(`${p.name}: "${s.type}" is not a known section type.`);
  if (plan.headlines.length < 1) faults.push('The plan has no headline.');
  return { plan, faults };
}
export function shapeSection(s, page, n) {
  return { id: str(s.id).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || `${page.address.replace(/\//g, '') || 'home'}-${n + 1}`, type: str(s.type), layout: ['a', 'b', 'c'].includes(s.layout) ? s.layout : 'a', heading: str(s.heading),
    text: arr(s.text).map(str).filter(Boolean), items: arr(s.items).filter((i) => i && typeof i === 'object').map((i) => ({ title: str(i.title), text: str(i.text), extra: str(i.extra), price: str(i.price), picture: str(i.picture) })),
    button: s.button?.label ? { label: str(s.button.label), to: str(s.button.to) } : null, source: ids(s.source), state: s.state === 'drafted' ? 'drafted' : 'confirmed' };
}
export function shapeContent(r) {
  const faults = [];
  if (!arr(r.pages).length) faults.push('The reply has no pages.');
  const pages = arr(r.pages).map((p) => { const o = { address: address(p.address), name: str(p.name), purpose: str(p.purpose), phrase: str(p.phrase), title: str(p.title), description: str(p.description), headline: str(p.headline), h1: str(p.h1), next_action: ACTIONS.includes(p.next_action) ? p.next_action : '' }; o.sections = arr(p.sections).map((s, n) => shapeSection(s, o, n)); return o; });
  const used = new Set();
  for (const p of pages) for (const s of p.sections) { let id = s.id, n = 1; while (used.has(`${p.address}${id}`)) id = `${s.id}-${++n}`; s.id = id; used.add(`${p.address}${id}`); if (!SECTION_TYPES.includes(s.type)) faults.push(`${p.name}: "${s.type}" is not a known section type.`); }
  return { content: { contract: 'site-content/1.0', pages, form: { fields: arr(r.form?.fields).map((f) => ({ label: str(f.label), type: ['text', 'email', 'tel', 'textarea', 'select', 'date'].includes(f.type) ? f.type : 'text', required: !!f.required, options: arr(f.options).map(str) })).filter((f) => f.label), success: str(r.form?.success), error: str(r.form?.error), consent: str(r.form?.consent) },
    auto_reply: { subject: str(r.auto_reply?.subject), body: str(r.auto_reply?.body) }, drafted: arr(r.drafted), follow_ups: arr(r.follow_ups), later: arr(r.later) }, faults };
}
