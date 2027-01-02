// What a visitor sees: one question at a time, then the result. Every text is put in as text, never as markup.
// OFFER, BRAND, UI and LIVE are set by the builder above this script, followed by the rules from check.mjs.
{
  const root = document.querySelector('main');
  const from = source(location.search);
  const key = `check:${OFFER.id}`;
  let answers = {}, step = 0;
  try { const kept = JSON.parse(sessionStorage.getItem(key)); if (kept && kept.v === OFFER.questions.length) ({ answers, step } = kept); } catch { /* private window: start fresh */ }

  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null && v !== false) k.startsWith('on') ? n.addEventListener(k.slice(2), v) : n.setAttribute(k, v === true ? '' : v);
    n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
    return n;
  };
  const keep = () => { try { sessionStorage.setItem(key, JSON.stringify({ v: OFFER.questions.length, answers, step })); } catch { /* fine */ } };
  // Counting without names or cookies: one tiny picture is asked for, only on a live page with a counter.
  const seen = new Set();
  const count = (what) => { if (!LIVE || !BRAND.counter || seen.has(what)) return; seen.add(what); new Image().src = `https://${BRAND.counter}.goatcounter.com/count?p=${encodeURIComponent(`${OFFER.id}/${what}${from ? `/${from}` : ''}`)}&e=true&rnd=${Math.random().toString(36).slice(2)}`; };
  const band = (...kids) => el('div', { class: 'band' }, el('p', { class: 'name' }, BRAND.name), ...kids);
  const show = (cls, focus, ...kids) => { root.className = cls; root.replaceChildren(...kids); if (focus) { const h = root.querySelector('[data-focus]'); if (h) h.focus({ preventScroll: true }); scrollTo({ top: 0 }); } };

  function question(focus) {
    const q = OFFER.questions[step], n = OFFER.questions.length;
    const go = (value) => { count('start'); answers[q.id] = value; step += 1; keep(); step < n ? question(true) : done(true); };
    let body;
    if (q.type === 'number') {
      const wrong = el('p', { class: 'wrong', role: 'alert' });
      const field = el('input', { type: 'number', id: 'n', inputmode: 'decimal', min: q.min, max: q.max, step: 'any', value: answers[q.id], 'aria-labelledby': 'ask', 'aria-describedby': q.hint ? 'hint' : undefined });
      body = el('form', { novalidate: true, onsubmit: (e) => { e.preventDefault(); const v = Number(field.value); if (!field.value || !(v >= q.min && v <= q.max)) { wrong.textContent = UI.number.replace('{min}', q.min).replace('{max}', q.max); field.focus(); } else go(v); } }, el('div', { class: 'number' }, field, q.unit), wrong, el('div', { class: 'acts' }, el('button', { class: 'btn' }, UI.go)));
    } else body = el('ul', { class: 'answers' }, q.answers.map((a, i) => el('li', {}, el('button', { type: 'button', 'aria-pressed': answers[q.id] === i ? 'true' : 'false', onclick: () => go(i) }, a.text))));
    show(step ? 'on' : 'start', focus,
      band(el('h1', {}, OFFER.title), el('p', { class: 'lead' }, OFFER.lead), OFFER.audience && el('p', { class: 'who' }, OFFER.audience)),
      el('div', { class: 'work' },
        el('div', { class: 'steps', 'aria-hidden': 'true' }, OFFER.questions.map((_, i) => el('i', { class: i <= step ? 'on' : undefined }))),
        el('div', { class: 'where' }, el('span', {}, UI.step.replace('{n}', step + 1).replace('{all}', n)), step > 0 && el('button', { class: 'back', type: 'button', onclick: () => { step -= 1; keep(); question(true); } }, UI.back)),
        el('h2', { class: 'ask', id: 'ask', tabindex: '-1', 'data-focus': true }, q.ask), q.hint && el('p', { class: 'hint', id: 'hint' }, q.hint), body));
  }

  const paragraphs = (lines) => lines.map((l) => (l.startsWith('- ') ? el('p', { class: 'li' }, l.slice(2)) : el('p', {}, l)));
  const copy = (text, said) => async () => { try { await navigator.clipboard.writeText(text()); said.textContent = UI.copied; } catch { said.textContent = UI.notCopied; } };

  function done(focus) {
    if (focus) count('finish'); // not again when the page is only loaded again
    const r = result(OFFER, answers), stopped = r.stops.length > 0;
    const again = () => { answers = {}; step = 0; keep(); question(true); };
    const figure = stopped ? null : OFFER.kind === 'score' ? [String(r.score), UI.of100] : OFFER.kind === 'amount' ? (r.values.low ? [`${r.values.low}\u2013${r.values.high}`, OFFER.amount.unit] : [r.values.total, OFFER.amount.unit]) : null;
    show('done', focus,
      band(el('div', { class: 'top' }, figure && el('div', { class: 'figure' }, figure[0], el('small', {}, figure[1])),
        el('div', {}, el('h1', { tabindex: '-1', 'data-focus': true }, stopped ? UI.stopTitle : r.title), el('p', { class: 'lead' }, stopped ? r.stops[0] : r.text), OFFER.kind === 'score' && !stopped && el('div', { class: 'scale', 'aria-hidden': 'true' }, el('i', { style: `width:${Math.max(2, r.score)}%` }))))),
      el('div', { class: 'work' },
        stopped && r.stops.length > 1 && el('div', { class: 'stop' }, r.stops.slice(1).map((s) => el('p', {}, s))),
        !stopped && r.outcome && el('section', {}, el('h2', {}, UI.steps), el('ol', { class: 'plain' }, (r.outcome.steps || []).map((s) => el('li', {}, s)))),
        !stopped && r.says.length > 0 && el('section', {}, el('h2', {}, UI.says), el('ul', { class: 'plain' }, r.says.map((s) => el('li', {}, s)))),
        !stopped && r.weak.length > 0 && el('section', {}, el('h2', {}, OFFER.kind === 'amount' ? UI.largest : UI.weak),
          el('ol', { class: 'points' }, r.weak.map((w) => el('li', {}, el('div', {}, el('h3', {}, w.q.topic), el('p', { class: 'yours' }, `${UI.yours} ${w.a.text}`)), el('div', {}, el('p', {}, w.q.why), el('p', {}, el('b', {}, UI.first), w.q.fix)))))),
        !stopped && OFFER.sample && el('section', {}, el('h2', {}, OFFER.sample.title), el('p', { class: 'hint', style: 'margin:8px 0 0' }, OFFER.sample.intro), sheet()),
        !stopped && nextStep(r), !stopped && mail(r),
        el('div', { class: 'acts' }, el('button', { class: 'btn quiet', type: 'button', onclick: () => print() }, UI.print), el('button', { class: 'btn quiet', type: 'button', onclick: again }, UI.again))));
  }

  function sheet() {
    const said = el('p', { class: 'said', role: 'status' });
    return el('div', {}, el('div', { class: 'sheet' }, paragraphs(OFFER.sample.body)), el('div', { class: 'acts' }, el('button', { class: 'btn quiet', type: 'button', onclick: copy(() => OFFER.sample.body.join('\n\n'), said) }, UI.copySample)), said);
  }

  function nextStep(r) {
    const n = r.next, link = n.link && withSource(n.link, from), said = el('p', { class: 'said', role: 'status' });
    const out = (href, text, cls) => el('a', { class: `btn ${cls || ''}`, href, target: '_blank', rel: 'noopener', onclick: () => count('next') }, text);
    const kids = [el('h2', {}, n.title), el('p', {}, n.text), (n.points || []).length > 0 && el('ul', {}, n.points.map((p) => el('li', {}, p)))];
    // A message the visitor reads and sends from their own app. Nothing is sent by this page.
    const write = (start, label) => {
      const box = el('textarea', { id: 'message' }); box.value = start;
      const subject = encodeURIComponent(OFFER.title);
      return [el('label', { for: 'message' }, label), box, el('div', { class: 'acts' },
        BRAND.whatsapp && el('a', { class: 'btn', href: '#', target: '_blank', rel: 'noopener', onclick: (e) => { count('next'); e.currentTarget.href = `https://wa.me/${BRAND.whatsapp}?text=${encodeURIComponent(box.value)}`; } }, UI.whatsapp),
        BRAND.email && el('a', { class: `btn ${BRAND.whatsapp ? 'quiet' : ''}`, href: '#', onclick: (e) => { count('next'); e.currentTarget.href = `mailto:${BRAND.email}?subject=${subject}&body=${encodeURIComponent(box.value)}`; } }, UI.email),
        el('button', { class: 'btn quiet', type: 'button', onclick: copy(() => box.value, said) }, UI.copy)), BRAND.email && el('p', { class: 'small' }, `${UI.orWrite} ${BRAND.email}`), said, el('p', { class: 'small' }, UI.ownApp)];
    };
    if (n.ending === 'buy') {
      if (n.price) kids.push(el('p', { class: 'price' }, n.price));
      if (link) kids.push(el('div', { class: 'acts' }, out(link, n.button)));
      else kids.push(el('p', {}, el('strong', {}, UI.notYet)), ...write(`${UI.tellMe}: ${OFFER.offer}\n${message(OFFER, r, from)}`, UI.yourMessage));
    }
    if (n.ending === 'enquiry') { if (link) kids.push(el('div', { class: 'acts' }, out(link, n.linkLabel || link, 'quiet'))); kids.push(...write(message(OFFER, r, from), UI.yourMessage)); }
    if (n.ending === 'form') {
      const text = r.weak.length ? r.weak.map((w, i) => `${i + 1}. ${w.q.topic}: about ${w.a.value} ${OFFER.amount ? OFFER.amount.unit : ''}`).join('\n') : r.title;
      const box = el('textarea', { id: 'message', style: 'min-height:120px' }); box.value = text;
      kids.push(el('label', { for: 'message' }, UI.yourList), box, el('div', { class: 'acts' }, el('button', { class: 'btn quiet', type: 'button', onclick: copy(() => box.value, said) }, UI.copy), link && out(link, n.button)), said);
    }
    if (n.ending === 'store' || n.ending === 'page') { if (n.disclosure) kids.push(el('p', { class: 'disclosure' }, n.disclosure)); kids.push(el('div', { class: 'acts' }, link ? out(link, n.button) : el('p', {}, el('strong', {}, UI.noLink)))); }
    if (n.note) kids.push(el('p', { class: 'small' }, n.note));
    return el('section', { class: 'next' }, kids);
  }

  // Only when the business has an email list. The form goes straight to the list service, in a new tab.
  function mail(r) {
    if (!BRAND.list || !OFFER.mail) return null;
    const hidden = (name, value) => el('input', { type: 'hidden', name, value });
    const said = el('p', { class: 'said', role: 'status' });
    return el('section', { class: 'mail' }, el('h2', {}, OFFER.mail.text), el('form', { action: BRAND.list, method: 'post', target: '_blank', rel: 'noopener', onsubmit: () => { count('mail'); said.textContent = UI.mailSent; } },
      el('div', {}, el('label', { for: 'email' }, UI.address), el('input', { type: 'email', name: 'EMAIL', id: 'email', required: true, autocomplete: 'email' })),
      hidden('CHECK', OFFER.id), hidden('RESULT', (r.values.score || r.title).slice(0, 90)),
      el('label', { class: 'tick' }, el('input', { type: 'checkbox', required: true, id: 'yes' }), el('span', {}, UI.consent.replace('{brand}', BRAND.name).replace('{topic}', OFFER.mail.topic))),
      el('div', {}, el('button', { class: 'btn' }, UI.send)), said));
  }

  const notes = [UI.stays.replace('{brand}', BRAND.name), BRAND.counter && LIVE && UI.counted, BRAND.list && UI.listNote, UI.sendNote, UI.rights.replace('{brand}', BRAND.name).replace('{email}', BRAND.email || UI.noEmail)];
  document.querySelector('footer').append(el('details', {}, el('summary', {}, UI.privacy), el('div', {}, notes.filter(Boolean).map((t) => el('p', {}, t)), BRAND.privacy && el('p', {}, el('a', { href: BRAND.privacy, target: '_blank', rel: 'noopener' }, UI.privacyLink)))), el('p', {}, `${BRAND.name}, ${BRAND.legal}`));
  step >= OFFER.questions.length ? done(false) : question(false);
}
