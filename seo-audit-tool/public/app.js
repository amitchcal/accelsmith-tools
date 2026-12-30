// Small helpers for the owner's screens: copy, watch a running audit, open the steps on a wide screen, send a form once.
(function () {
  'use strict';
  var d = document, all = function (s) { return Array.prototype.slice.call(d.querySelectorAll(s)); };

  /* On a wide screen all steps are visible. On a phone they open with a tap. */
  var wide = window.matchMedia ? window.matchMedia('(min-width:761px)') : { matches: true }, box = d.querySelector('[data-steps]');
  function show() { if (box) box.open = wide.matches; } show(); if (wide.addEventListener) wide.addEventListener('change', show);

  /* navigator.clipboard works only on https and on this computer; over Wi-Fi the older way is used */
  function copy(area, done) {
    var old = function () { area.focus(); area.select(); area.setSelectionRange(0, area.value.length); var ok = false; try { ok = d.execCommand('copy'); } catch (e) { ok = false; } done(ok); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(area.value).then(function () { done(true); }, old); else old();
  }
  all('[data-copy]').forEach(function (b) { b.addEventListener('click', function () { var said = b.parentNode.querySelector('.said'); copy(d.getElementById(b.dataset.copy), function (ok) { b.focus(); if (said) said.textContent = ok ? 'Copied' : 'Please mark the text and copy it with Ctrl and C'; }); }); });

  all('form').forEach(function (f) { f.addEventListener('submit', function (e) { if (f.dataset.sent) { e.preventDefault(); return; } f.dataset.sent = '1'; setTimeout(function () { delete f.dataset.sent; }, 4000); }); });

  /* a running audit: ask again, then load the page anew when it is over */
  all('[data-watch]').forEach(function (w) {
    var look = function () { fetch(w.dataset.watch, { headers: { Accept: 'application/json' } }).then(function (r) { return r.json(); }).then(function (j) { if (j.over) location.href = j.to || location.href; else { var n = w.querySelector('[data-pages]'), t = w.querySelector('[data-now]'); if (n) n.textContent = j.pages; if (t) t.textContent = j.now; setTimeout(look, 1500); } }).catch(function () { setTimeout(look, 4000); }); };
    setTimeout(look, 1000);
  });
})();
