/* The form itself. The page gives it one object: { mode, form, client, project_key, owner, send_to, known, answers, files, send_url, save_url }.
   mode: client = the client fills it in; preview = the owner reads it; owner = the owner types or checks answers. */
(function () {
  'use strict';
  var cfg = JSON.parse(document.getElementById('form-data').textContent), P = window.AnswersPdf, root = document.getElementById('form');
  var KEY = 'answers:' + cfg.project_key + ':' + (cfg.form_mark || ''), secs = cfg.form.sections, step = 0;
  var state = { answers: {}, files: [], agreed_at: '', step: 0 };

  Object.keys(cfg.answers || {}).forEach(function (id) { state.answers[id] = JSON.parse(JSON.stringify(cfg.answers[id])); });
  Object.keys(cfg.known || {}).forEach(function (id) { if (!state.answers[id]) state.answers[id] = { value: JSON.parse(JSON.stringify(cfg.known[id])), known: 'unchanged' }; });
  state.files = cfg.files || [];
  if (cfg.mode === 'client') try { var old = JSON.parse(localStorage.getItem(KEY)); if (old && old.answers) state = old; } catch (e) { /* no store in this browser: the form still works */ }
  step = Math.min(state.step || 0, secs.length);

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] == null || attrs[k] === false) return; if (k === 'text') n.textContent = attrs[k]; else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]); else n.setAttribute(k, attrs[k] === true ? '' : attrs[k]); });
    [].concat(kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  var savedAt;
  function save() {
    state.step = step;
    if (cfg.mode === 'client') try { localStorage.setItem(KEY, JSON.stringify(state)); if (savedAt) savedAt.textContent = 'Kept on this device'; } catch (e) { if (savedAt) savedAt.textContent = 'This browser cannot keep your answers. Please finish in one go.'; }
  }
  function ans(id) { return state.answers[id] || (state.answers[id] = { value: '' }); }
  function touch(id) {
    var a = ans(id);
    if (a.known && cfg.known && cfg.known[id] !== undefined) a.known = JSON.stringify(a.value) === JSON.stringify(cfg.known[id]) ? 'unchanged' : 'changed';
    save();
  }
  function words(t) { return (t || '').trim().split(/\s+/).filter(Boolean).length; }

  function box(q, id, get, set, names) {
    var long = q.type === 'long', nudge = q.nudge ? el('p', { class: 'nudge', id: id + '-n' }) : null;
    var i = el(long ? 'textarea' : 'input', { id: id, type: long ? null : 'text', placeholder: q.ph, 'aria-describedby': names, maxlength: long ? 8000 : 600, rows: long ? 4 : null });
    i.value = get() || '';
    function show() { if (nudge) nudge.textContent = i.value.trim() && words(i.value) < 25 ? q.nudge : ''; }
    i.addEventListener('input', function () { set(i.value); show(); }); show();
    return [i, nudge];
  }
  function choices(q) {
    var many = q.type === 'many', a = ans(q.id), list = Array.isArray(a.value) ? a.value : a.value ? [a.value] : [];
    return q.opts.map(function (o, n) {
      var i = el('input', { type: many ? 'checkbox' : 'radio', name: q.id, id: q.id + '-' + n });
      i.checked = list.indexOf(o) >= 0;
      i.addEventListener('change', function () {
        if (many) { a.value = q.opts.filter(function (x, k) { return document.getElementById(q.id + '-' + k).checked; }); } else a.value = o;
        touch(q.id);
      });
      return el('label', { class: 'choice', for: q.id + '-' + n }, [i, el('span', { text: o })]);
    });
  }
  function group(q) {
    var a = ans(q.id), holder = el('div');
    if (!Array.isArray(a.value) || !a.value.length) a.value = [{}];
    function draw(focus) {
      holder.textContent = '';
      a.value.forEach(function (it, n) {
        var b = el('div', { class: 'block', role: 'group', 'aria-label': q.item + ' ' + (n + 1) }, [el('div', { class: 'blockhead' }, [el('span', { text: q.item + ' ' + (n + 1) }),
          a.value.length > 1 ? el('button', { type: 'button', class: 'link', text: 'Remove', 'aria-label': 'Remove ' + q.item + ' ' + (n + 1), onclick: function () { a.value.splice(n, 1); touch(q.id); draw(); } }) : null])]);
        q.fields.forEach(function (f) {
          var id = q.id + '-' + n + '-' + f.id;
          b.appendChild(el('label', { class: 'sub', for: id, text: f.label }));
          if (f.hint) b.appendChild(el('p', { class: 'hint', id: id + '-h', text: f.hint }));
          box(f, id, function () { return it[f.id]; }, function (v) { it[f.id] = v; touch(q.id); }, f.hint ? id + '-h' : null).forEach(function (x) { if (x) b.appendChild(x); });
        });
        holder.appendChild(b);
      });
      holder.appendChild(el('button', { type: 'button', class: 'btn second', style: 'margin-top:16px', text: q.add || 'Add another', onclick: function () { a.value.push({}); touch(q.id); draw(true); } }));
      if (focus) holder.querySelector('.block:last-of-type input,.block:last-of-type textarea').focus();
    }
    draw();
    return holder;
  }
  function question(q) {
    var a = ans(q.id), one = q.type === 'short' || q.type === 'long', desc = q.hint ? q.id + '-h' : null;
    var card = el(one ? 'div' : 'fieldset', { class: 'q', id: 'q-' + q.id, style: one ? null : 'min-width:0' });
    var must = q.must ? el('span', { class: 'must', text: 'Essential' }) : null;
    card.appendChild(one ? el('label', { for: q.id }, [q.label, must]) : el('legend', { class: 'label', style: 'float:left;width:100%;padding:0' }, [q.label, must]));
    if (!one) card.appendChild(el('div', { style: 'clear:both' }));
    if (q.hint) card.appendChild(el('p', { class: 'hint', id: desc, text: q.hint }));
    if (q.line) card.appendChild(el('p', { class: 'line', text: q.line }));
    if (a.known) card.appendChild(el('span', { class: 'known', text: 'From our call. Please correct it if needed.' }));
    if (a.typing_needed) card.appendChild(el('p', { class: 'line', text: 'Part of this answer is a picture in the PDF. Please type it.' }));
    if (one) box(q, q.id, function () { return a.value; }, function (v) { a.value = v; touch(q.id); }, desc).forEach(function (x) { if (x) card.appendChild(x); });
    else if (q.type === 'group') card.appendChild(group(q));
    else choices(q).forEach(function (c) { card.appendChild(c); });
    if (q.note) {
      card.appendChild(el('label', { class: 'small', for: q.id + '-note', text: q.note }));
      box({ type: 'short' }, q.id + '-note', function () { return a.note; }, function (v) { a.note = v; touch(q.id); }).forEach(function (x) { if (x) card.appendChild(x); });
    }
    if (q.draft) {
      var d = el('input', { type: 'checkbox', id: q.id + '-draft' }); d.checked = !!a.draft;
      d.addEventListener('change', function () { if (d.checked) a.draft = true; else delete a.draft; save(); });
      card.appendChild(el('label', { class: 'choice', for: q.id + '-draft' }, [d, el('span', { text: 'Please draft this for me' })]));
    }
    return card;
  }
  function go(n, focus) {
    step = n; save(); draw();
    var t = focus && document.getElementById(focus);
    if (t) { t.scrollIntoView(); (t.querySelector('input,textarea,button') || t).focus({ preventScroll: true }); } else { window.scrollTo(0, 0); var h = root.querySelector('h1'); if (h) h.focus({ preventScroll: true }); }
  }
  function head(title, intro) {
    var total = secs.length + 1;
    return [
      el('ol', { class: 'steps', 'aria-label': 'Sections' }, secs.map(function (s, n) { return s.title; }).concat(['Finish']).map(function (t, n) {
        return el('li', { class: n === step ? 'now' : n < step ? 'done' : '' }, el('button', { type: 'button', title: t, 'aria-label': t, 'aria-current': n === step ? 'step' : null, onclick: function () { go(n); } }, el('i')));
      })),
      el('p', { class: 'count', text: 'Part ' + (step + 1) + ' of ' + total }),
      el('h1', { tabindex: '-1', text: title }), el('p', { class: 'intro', text: intro })];
  }
  function draw() {
    root.textContent = '';
    if (step >= secs.length) return finish();
    var s = secs[step];
    head(s.title, s.intro).forEach(function (x) { root.appendChild(x); });
    s.q.forEach(function (q) { root.appendChild(question(q)); });
    savedAt = el('span', { class: 'saved', role: 'status' });
    root.appendChild(el('div', { class: 'bar' }, [step ? el('button', { type: 'button', class: 'btn second', text: 'Back', onclick: function () { go(step - 1); } }) : el('span'), savedAt,
      el('button', { type: 'button', class: 'btn', text: step === secs.length - 1 ? 'Go to finish' : 'Next', onclick: function () { go(step + 1); } })]));
  }

  function clean() {
    var out = {};
    Object.keys(state.answers).forEach(function (id) {
      var a = state.answers[id], v = a.value, o = {};
      if (Array.isArray(v)) v = v.filter(function (x) { return x && (typeof x !== 'object' || Object.keys(x).some(function (k) { return x[k]; })); });
      if (P.isEmpty(v) && !a.draft && !a.note) return;
      o.value = v; if (a.note) o.note = a.note; if (a.draft) o.draft = true; if (a.known) o.known = a.known;
      out[id] = o;
    });
    return out;
  }
  function isoIndia(d) { var x = new Date(d.getTime() + 330 * 60000).toISOString(); return x.slice(0, 19) + '+05:30'; }
  function result() {
    return { contract: 'client-answers/1.0', form_version: cfg.form.form_version, pack: cfg.form.pack, project_key: cfg.project_key, client: cfg.client, language: 'en-IN',
      completed_at: isoIndia(new Date()), consent: { agreed: !!state.agreed_at, at: state.agreed_at }, answers: clean(), files_listed: state.files };
  }
  function b64(id) { var s = atob(document.getElementById(id).textContent.trim()), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  async function fonts() {
    if (document.getElementById('font-regular')) return { regular: b64('font-regular'), bold: b64('font-bold') };
    var r = await Promise.all(['/assets/fonts/NotoSans_400Regular.ttf', '/assets/fonts/NotoSans_700Bold.ttf'].map(function (u) { return fetch(u).then(function (x) { return x.arrayBuffer(); }); }));
    return { regular: new Uint8Array(r[0]), bold: new Uint8Array(r[1]) };
  }
  /* Letters the PDF font lacks are drawn with the fonts of this phone or computer. */
  async function drawText(text, width, size) {
    var scale = 3, font = size * scale + 'px "Noto Sans Bengali","Nirmala UI","Noto Sans Devanagari","Kohinoor Bangla",system-ui,sans-serif', c = document.createElement('canvas'), x = c.getContext('2d'), lines = [], cur = '';
    if (!x) return [];
    x.font = font;
    text.split(/\s+/).forEach(function (w) { var n = cur ? cur + ' ' + w : w; if (cur && x.measureText(n).width > width * scale) { lines.push(cur); cur = w; } else cur = n; });
    if (cur) lines.push(cur);
    return Promise.all(lines.map(function (l) {
      x.font = font; c.width = Math.ceil(Math.min(x.measureText(l).width + 4, width * scale)); c.height = Math.ceil(size * 1.55 * scale);
      x.font = font; x.fillStyle = '#1c2126'; x.fillText(l, 0, size * 1.12 * scale);
      var w = c.width / scale, h = c.height / scale;
      return new Promise(function (ok) { c.toBlob(function (b) { b.arrayBuffer().then(function (a) { ok({ png: new Uint8Array(a), w: w, h: h }); }); }, 'image/png'); });
    }));
  }
  async function pdf() { return P.make({ PDFLib: window.PDFLib, fontkit: window.fontkit, fonts: await fonts(), drawText: drawText, form: cfg.form, answers: result(), owner: cfg.owner, accent: '#a8401c' }); }
  window.makeClientPdf = pdf;

  function finish() {
    var open = [];
    secs.forEach(function (s, n) { s.q.forEach(function (q) { if (q.must && !P.isAnswered(state.answers[q.id])) open.push([n, q]); }); });
    head('Finish', cfg.mode === 'owner' ? 'Check the open questions, then save the answers.' : 'Two short things, then you can download your answers.').forEach(function (x) { root.appendChild(x); });
    root.appendChild(el('div', { class: 'q' + (open.length ? '' : ' ok') }, [
      el('span', { class: 'label', text: open.length ? open.length + (open.length === 1 ? ' essential question is' : ' essential questions are') + ' still open' : 'Every essential question has an answer' }),
      open.length ? el('p', { class: 'hint', text: 'You can finish without them. We will ask you later.' }) : null,
      open.length ? el('ul', { class: 'open' }, open.map(function (o) { return el('li', {}, el('button', { type: 'button', class: 'link', text: o[1].label, onclick: function () { go(o[0], 'q-' + o[1].id); } })); })) : null]));

    var names = el('textarea', { id: 'files', rows: 4 }); names.value = state.files.join('\n');
    names.addEventListener('input', function () { state.files = names.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean); save(); });
    var picker = el('input', { type: 'file', multiple: true, id: 'pick', class: 'sr', onchange: function () { Array.prototype.forEach.call(picker.files, function (f) { if (state.files.indexOf(f.name) < 0) state.files.push(f.name); }); names.value = state.files.join('\n'); save(); } });
    root.appendChild(el('div', { class: 'q' }, [el('label', { for: 'files', text: 'Which files will you send us?' }),
      el('p', { class: 'hint', text: 'Logo, photographs, menu, brochure, certificates. One name on each line. Send the files themselves together with the PDF. Nothing is uploaded here.' }),
      names, picker, el('button', { type: 'button', class: 'btn second', style: 'margin-top:12px', text: 'Choose files to add their names', onclick: function () { picker.click(); } })]));

    if (cfg.mode === 'preview') { root.appendChild(el('p', { class: 'line', text: 'This is how the client sees the form. Nothing is kept here.' })); return; }
    if (cfg.mode === 'owner') {
      var msg = el('p', { role: 'status', class: 'saved' });
      root.appendChild(el('div', { class: 'bar' }, [el('button', { type: 'button', class: 'btn second', text: 'Back', onclick: function () { go(step - 1); } }), msg, el('button', { type: 'button', class: 'btn', text: 'Save these answers', onclick: function () {
        fetch(cfg.save_url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answers: clean(), files_listed: state.files }) }).then(function (r) { return r.json(); }).then(function (j) { if (j.to) (window.top || window).location.href = j.to; else msg.textContent = j.error || 'Not saved.'; }).catch(function () { msg.textContent = 'Not saved. Is the app still running?'; });
      } })]));
      return;
    }
    var ok = el('input', { type: 'checkbox', id: 'agree' }); ok.checked = !!state.agreed_at;
    var status = el('p', { role: 'status' }), after = el('div');
    var dl = el('button', { type: 'button', class: 'btn', text: 'Download my answers (PDF)' }), up = cfg.send_url ? el('button', { type: 'button', class: 'btn second', text: 'Send to ' + cfg.owner }) : null;
    function sync() { dl.disabled = !ok.checked; if (up) up.disabled = !ok.checked; }
    ok.addEventListener('change', function () { state.agreed_at = ok.checked ? isoIndia(new Date()) : ''; save(); sync(); });
    root.appendChild(el('div', { class: 'q' }, [el('span', { class: 'label', text: 'What happens with your answers' }),
      el('p', { class: 'hint', text: cfg.owner + ' receives these answers and uses them only to plan, write and build your website, and to answer you. They are kept while the work goes on. To have them deleted, write to ' + (cfg.send_to || cfg.owner) + '.' }),
      el('label', { class: 'choice', for: 'agree' }, [ok, el('span', { text: 'I agree that ' + cfg.owner + ' uses my answers in this way.' })])]));
    async function build(btn) {
      btn.disabled = true; status.className = ''; status.textContent = 'Making your PDF. This takes a few seconds.';
      try { return await pdf(); } catch (e) { status.className = 'err'; status.textContent = 'The PDF could not be made on this device. Your answers are still here. Please open the form in Chrome or on a computer, or tell ' + cfg.owner + '.'; if (window.console) console.error(e); return null; } finally { sync(); }
    }
    dl.addEventListener('click', async function () {
      var r = await build(dl); if (!r) return;
      var a = el('a', { href: URL.createObjectURL(new Blob([r.pdf], { type: 'application/pdf' })), download: cfg.project_key + '-answers.pdf' });
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 60000);
      status.textContent = '';
      after.textContent = '';
      after.appendChild(el('div', { class: 'q ok' }, [el('span', { class: 'label', text: 'Your PDF is ready' }), el('p', { text: 'Send it to ' + cfg.owner + (cfg.send_to ? ' at ' + cfg.send_to : '') + ' or on WhatsApp, together with your files. Send the PDF itself, not a print or a screenshot.' }), el('p', { class: 'hint', text: 'Form code' }), el('span', { class: 'code', text: r.code })]));
    });
    if (up) up.addEventListener('click', async function () {
      var r = await build(up); if (!r) return;
      try {
        var x = await fetch(cfg.send_url, { method: 'POST', headers: { 'Content-Type': 'application/pdf' }, body: r.pdf });
        if (!x.ok) throw new Error();
        status.textContent = 'Your answers have reached ' + cfg.owner + '. Form code ' + r.code + '. Please send your files separately.';
      } catch (e) { status.className = 'err'; status.textContent = 'Sending did not work. Please use the Download button and send the PDF yourself.'; }
    });
    sync();
    root.appendChild(el('div', { class: 'bar', style: 'justify-content:flex-start' }, [dl, up]));
    root.appendChild(status); root.appendChild(after);
    root.appendChild(el('div', { class: 'bar' }, el('button', { type: 'button', class: 'btn second', text: 'Back', onclick: function () { go(step - 1); } })));
  }
  draw();
})();
