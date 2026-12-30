// Small helpers for the owner's screens: copy, drop, count, watch a running job, show and measure the site.
(function () {
  'use strict';
  var d = document, all = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };

  /* copy. navigator.clipboard works only on https and on this computer; over Wi-Fi the older way is used */
  function copy(area, done) {
    var old = function () { area.classList.add('show'); area.focus(); area.select(); area.setSelectionRange(0, area.value.length); var ok = false; try { ok = d.execCommand('copy'); } catch (e) { ok = false; } area.classList.remove('show'); done(ok); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(area.value).then(function () { done(true); }, old); else old();
  }
  all('[data-copy]').forEach(function (b) { b.addEventListener('click', function () { var said = b.parentNode.querySelector('.said'); copy(d.getElementById(b.dataset.copy), function (ok) { b.focus(); if (said) said.textContent = ok ? 'Copied' : 'Please mark the text and copy it with Ctrl and C'; }); }); });

  /* drop area */
  all('.drop').forEach(function (z) {
    var i = z.querySelector('input[type=file]'), ul = z.querySelector('ul'); if (!i) return;
    var show = function () { ul.textContent = ''; Array.prototype.forEach.call(i.files, function (f) { var li = d.createElement('li'); li.textContent = f.name + ' (' + Math.max(1, Math.round(f.size / 1024)) + ' KB)'; ul.appendChild(li); }); };
    i.addEventListener('change', show);
    ['dragover', 'dragenter'].forEach(function (n) { z.addEventListener(n, function (e) { e.preventDefault(); z.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (n) { z.addEventListener(n, function (e) { e.preventDefault(); z.classList.remove('over'); }); });
    z.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files.length) { i.files = e.dataTransfer.files; show(); } });
  });

  /* characters used */
  all('[data-count]').forEach(function (i) { var p = i.dataset.count.split('-'), o = d.createElement('p'); o.className = 'hint'; i.after(o); var n = function () { var l = i.value.length; o.textContent = l + ' characters. Wanted: ' + p[0] + ' to ' + p[1] + '.'; o.style.color = l < +p[0] || l > +p[1] ? '#a4231b' : ''; }; i.addEventListener('input', n); n(); });

  /* a long form is sent once */
  all('form').forEach(function (f) { f.addEventListener('submit', function (e) { if (f.dataset.sent) { e.preventDefault(); return; } f.dataset.sent = '1'; setTimeout(function () { delete f.dataset.sent; }, 4000); }); });

  /* a running job: ask again and again, then load the page anew */
  all('[data-watch]').forEach(function (w) {
    var gap = +w.dataset.gap || 3000, look = function () { fetch(w.dataset.watch, { headers: { Accept: 'application/json' } }).then(function (r) { return r.json(); }).then(function (j) { if (j.over) location.reload(); else { if (j.text) w.textContent = j.text; setTimeout(look, gap); } }).catch(function () { setTimeout(look, gap * 2); }); };
    setTimeout(look, gap);
  });

  /* the site at three widths */
  var pick = d.getElementById('page-pick'), base = pick && pick.dataset.base;
  function fit() { all('.frame').forEach(function (f) { var w = +f.dataset.w, i = f.querySelector('iframe'), shown = Math.min(w, +f.dataset.show), k = shown / w, h = 1500; i.style.width = w + 'px'; i.style.height = h + 'px'; i.style.transform = 'scale(' + k + ')'; f.style.width = shown + 'px'; f.style.height = Math.min(h * k, 720) + 'px'; }); }
  if (pick) { fit(); pick.addEventListener('change', function () { all('.frame iframe').forEach(function (i) { i.src = base + pick.value.slice(1); }); }); }

  /* measuring: every page is opened once at each width, in this browser */
  var go = d.getElementById('measure');
  if (go) go.addEventListener('click', async function () {
    var pages = JSON.parse(go.dataset.pages), widths = [360, 768, 1280], faults = [], said = d.getElementById('measured'), n = 0, box = d.createElement('div');
    box.setAttribute('aria-hidden', 'true'); box.style.cssText = 'position:fixed;left:-5000px;top:0;width:1300px;height:900px;overflow:hidden'; d.body.appendChild(box); go.disabled = true;
    for (var w of widths) for (var p of pages) {
      said.textContent = 'Looking at page ' + (++n) + ' of ' + pages.length * widths.length;
      var f = d.createElement('iframe'); f.tabIndex = -1; f.style.cssText = 'border:0;width:' + w + 'px;height:800px'; box.appendChild(f);
      var got = await new Promise(function (ok) { var t = setTimeout(function () { off(); ok([{ what: 'The page did not finish loading' }]); }, 20000), on = function (e) { if (e.source === f.contentWindow && e.origin === location.origin && e.data && e.data.measured) { off(); ok(e.data.measured); } }, off = function () { clearTimeout(t); window.removeEventListener('message', on); }; window.addEventListener('message', on); f.src = go.dataset.base + p.slice(1) + '?measure=1'; });
      got.forEach(function (x) { faults.push({ page: p, width: w, what: x.what }); }); f.remove();
    }
    box.remove();
    fetch(go.dataset.to, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pages: pages.length, faults: faults }) }).then(function (r) { if (r.ok) location.reload(); else said.textContent = 'The result could not be saved.'; });
  });
})();
