/* Makes the client's PDF: readable pages for people, and the same answers as an attached file for the app.
   Runs in the browser (also from a file without internet) and on the server, so there is one version of the layout. */
(function (g) {
  'use strict';
  var A4 = [595.28, 841.89], M = 54, W = A4[0] - 2 * M;

  /* SHA-256 written out, because a browser offers its own only on https pages. */
  function sha256(bytes) {
    var K = [], H = [], n = 2, i, j;
    function frac(x) { return ((x - Math.floor(x)) * 4294967296) | 0; }
    while (K.length < 64) {
      var prime = true;
      for (i = 2; i * i <= n; i++) if (n % i === 0) { prime = false; break; }
      if (prime) { if (H.length < 8) H.push(frac(Math.pow(n, 1 / 2))); K.push(frac(Math.pow(n, 1 / 3))); }
      n++;
    }
    var len = bytes.length, total = (((len + 8) >> 6) + 1) << 6, m = new Uint8Array(total), view = new DataView(m.buffer);
    m.set(bytes); m[len] = 0x80;
    view.setUint32(total - 8, Math.floor(len / 536870912)); view.setUint32(total - 4, (len << 3) >>> 0);
    var w = new Int32Array(64);
    function r(x, c) { return (x >>> c) | (x << (32 - c)); }
    for (i = 0; i < total; i += 64) {
      for (j = 0; j < 16; j++) w[j] = view.getInt32(i + j * 4);
      for (j = 16; j < 64; j++) {
        var a = w[j - 15], b = w[j - 2];
        w[j] = (w[j - 16] + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + w[j - 7] + (r(b, 17) ^ r(b, 19) ^ (b >>> 10))) | 0;
      }
      var s = H.slice();
      for (j = 0; j < 64; j++) {
        var t1 = (s[7] + (r(s[4], 6) ^ r(s[4], 11) ^ r(s[4], 25)) + ((s[4] & s[5]) ^ (~s[4] & s[6])) + K[j] + w[j]) | 0;
        var t2 = ((r(s[0], 2) ^ r(s[0], 13) ^ r(s[0], 22)) + ((s[0] & s[1]) ^ (s[0] & s[2]) ^ (s[1] & s[2]))) | 0;
        s = [(t1 + t2) | 0, s[0], s[1], s[2], (s[3] + t1) | 0, s[4], s[5], s[6]];
      }
      for (j = 0; j < 8; j++) H[j] = (H[j] + s[j]) | 0;
    }
    return H.map(function (x) { return ('00000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
  }

  function empty(v) {
    if (v == null || v === '') return true;
    if (Array.isArray(v)) return !v.length || v.every(function (x) { return x && typeof x === 'object' ? Object.keys(x).every(function (k) { return !x[k]; }) : !x; });
    return false;
  }
  function answered(a) { return !!a && (!empty(a.value) || !!a.draft); }
  function niceDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    return m ? Number(m[3]) + ' ' + ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m[2] - 1] + ' ' + m[1] : '';
  }

  /** A small writer: text that wraps, new pages, and pictures of letters that the font does not have. */
  async function writer(o) {
    var P = o.PDFLib, doc = await P.PDFDocument.create();
    doc.registerFontkit(o.fontkit);
    var reg = await doc.embedFont(o.fonts.regular, { subset: true }), bold = await doc.embedFont(o.fonts.bold, { subset: true });
    var has = new Set(reg.getCharacterSet()), page, y, pages = [], C = function (h) { return P.rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255); };
    var ink = C('#1c2126'), soft = C('#5a636c'), accent = C(o.accent || '#a8401c'), line = C('#d5d9dd');
    function newPage() { page = doc.addPage(A4); pages.push(page); y = A4[1] - M; }
    function room(h) { if (y - h < M + 16) newPage(); }
    function covered(t) { for (var ch of t) if (!has.has(ch.codePointAt(0)) && ch !== '\n') return false; return true; }
    function wrap(t, font, size, width) {
      var out = [], cur = '';
      t.split(/\s+/).filter(Boolean).forEach(function (word) {
        while (font.widthOfTextAtSize(word, size) > width) { // a very long word or address
          var n = word.length; while (n > 1 && font.widthOfTextAtSize(word.slice(0, n), size) > width) n--;
          if (cur) { out.push(cur); cur = ''; }
          out.push(word.slice(0, n)); word = word.slice(n);
        }
        var next = cur ? cur + ' ' + word : word;
        if (font.widthOfTextAtSize(next, size) > width) { out.push(cur); cur = word; } else cur = next;
      });
      if (cur) out.push(cur);
      return out;
    }
    async function text(t, s) {
      s = s || {};
      var font = s.bold ? bold : reg, size = s.size || 10, lead = size * 1.42, x = M + (s.indent || 0), width = W - (s.indent || 0);
      var paras = String(t).replace(/\r/g, '').replace(/[\t\u00a0]/g, ' ').replace(/[\u200b-\u200d\ufeff](?=[\x00-\x7f]|$)/g, '').split('\n').filter(function (p) { return p.trim(); });
      for (var i = 0; i < paras.length; i++) {
        var p = paras[i];
        if (!covered(p)) {
          var pics = o.drawText ? await o.drawText(p, width - 56, size) : [];
          if (!pics.length) { p = Array.from(p).map(function (c) { return has.has(c.codePointAt(0)) ? c : '?'; }).join(''); }
          for (var k = 0; k < pics.length; k++) {
            room(lead + 4);
            var im = await doc.embedPng(pics[k].png);
            page.drawImage(im, { x: x, y: y - pics[k].h, width: pics[k].w, height: pics[k].h });
            if (k === pics.length - 1) page.drawText('(picture)', { x: x + Math.min(pics[k].w + 6, width - 50), y: y - size, size: 8, font: reg, color: soft });
            y -= Math.max(pics[k].h, lead) + 1;
          }
          if (pics.length) { y -= 4; continue; }
        }
        wrap(p, font, size, width).forEach(function (l) {
          room(lead);
          page.drawText(l, { x: x, y: y - size, size: size, font: font, color: s.soft ? soft : s.accent ? accent : ink });
          y -= lead;
        });
        if (i < paras.length - 1) y -= size * 0.55; // a wider gap marks a new paragraph
      }
      y -= s.after == null ? 0 : s.after;
    }
    function rule() { room(12); page.drawLine({ start: { x: M, y: y - 4 }, end: { x: A4[0] - M, y: y - 4 }, thickness: 0.7, color: line }); y -= 12; }
    function footer(label) {
      pages.forEach(function (pg, i) {
        pg.drawText(cover(label) + '  |  page ' + (i + 1) + ' of ' + pages.length, { x: M, y: 30, size: 8, font: reg, color: soft });
      });
    }
    function cover(t) { return Array.from(t).map(function (c) { return has.has(c.codePointAt(0)) ? c : '?'; }).join(''); }
    newPage();
    return { doc: doc, text: text, rule: rule, footer: footer, newPage: newPage, gap: function (h) { y -= h; }, keep: room };
  }

  /** answers = the client-answers object. form = the composed form. Returns the bytes of the PDF and the checksum. */
  async function makeAnswersPdf(o) {
    var a = o.answers, json = new TextEncoder().encode(JSON.stringify(a, null, 1)), sum = sha256(json);
    var w = await writer(o), open = [];
    await w.text(a.client, { bold: true, size: 21, after: 2 });
    await w.text('Answers for the website', { size: 12, soft: true, after: 6 });
    await w.text(niceDate(a.completed_at) + '  |  ' + o.form.pack_name + '  |  for ' + o.owner, { size: 9.5, soft: true, after: 4 });
    w.rule();
    for (var s of o.form.sections) {
      var qs = s.q.filter(function (q) { return answered(a.answers[q.id]); });
      s.q.forEach(function (q) { if (!answered(a.answers[q.id])) open.push(q); });
      if (!qs.length) continue;
      w.keep(80); w.gap(8);
      await w.text(s.title, { bold: true, size: 14, accent: true, after: 5 });
      for (var q of qs) {
        var v = a.answers[q.id], items = Array.isArray(v.value) ? v.value : null;
        w.keep(44);
        await w.text('[' + q.id + '] ' + q.label, { bold: true, size: 9.5, after: 1 });
        if (v.draft && empty(v.value)) await w.text('(Please draft this for me)', {});
        else if (q.type === 'group' && items) {
          for (var i = 0; i < items.length; i++) {
            for (var f of q.fields) {
              if (!items[i][f.id]) continue;
              w.keep(30);
              await w.text('[' + q.id + '.' + (i + 1) + '.' + f.id + '] ' + f.label, { size: 8.5, soft: true, indent: 12 });
              await w.text(safe(items[i][f.id]), { indent: 12, after: 3 });
            }
            if (i < items.length - 1) w.gap(4);
          }
        } else if (items) for (var it of items) await w.text('• ' + it, {});
        else await w.text(safe(v.value), {});
        if (v.draft && !empty(v.value)) await w.text('(Please draft this for me)', { soft: true });
        if (v.note) await w.text('Note: ' + safe(v.note), { soft: true });
        if (v.known) await w.text(v.known === 'changed' ? '(From our call, changed by the client)' : '(From our call)', { soft: true, size: 8.5 });
        w.gap(8);
      }
    }
    w.gap(6);
    if (open.length) {
      await w.text('Questions without an answer', { bold: true, size: 14, accent: true, after: 4 });
      for (var n of open) await w.text(n.id + (n.must ? ' (essential)' : '') + ': ' + n.label, { size: 9 });
    }
    w.newPage();
    await w.text('About this file', { bold: true, size: 14, accent: true, after: 6 });
    await w.text('Form code: ' + sum.slice(0, 8), { bold: true, size: 13, after: 4 });
    await w.text('Project: ' + a.project_key + '\nForm: ' + a.pack + ' ' + a.form_version, { after: 6 });
    if (a.consent && a.consent.agreed) await w.text('Agreement given: ' + a.consent.at, { after: 6 });
    if (a.files_listed && a.files_listed.length) await w.text('Files the client will send: ' + a.files_listed.join(', '), { after: 6 });
    await w.text('Please send this file as it is. A print, a scan or a screenshot loses the attached answers, and somebody would have to type them again.', { soft: true });
    w.footer(a.client);
    await w.doc.attach(json, 'client-answers.json', { mimeType: 'application/json', description: 'The answers, for the website builder', creationDate: new Date(a.completed_at), modificationDate: new Date(a.completed_at) });
    w.doc.setTitle(a.client + ': answers for the website');
    w.doc.setSubject('client-answers/1.0 sha256=' + sum);
    w.doc.setCreator(o.owner); w.doc.setProducer('Website builder form');
    return { pdf: await w.doc.save(), checksum: sum, code: sum.slice(0, 8) };
  }
  // An answer that starts like a question number must not be mistaken for one when the text is read back.
  function safe(t) { return String(t).replace(/^(\s*)\[(?=[A-Z]{1,3}\d)/gm, '$1( ['); }

  g.AnswersPdf = { make: makeAnswersPdf, writer: writer, sha256: sha256, isEmpty: empty, isAnswered: answered, niceDate: niceDate };
})(typeof globalThis !== 'undefined' ? globalThis : window);
