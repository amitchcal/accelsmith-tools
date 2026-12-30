// Runs inside a page of the client's site while the builder measures it. It is never part of the finished site.
(function () {
  'use strict';
  var faults = [], add = function (t) { if (faults.length < 25 && !faults.some(function (f) { return f.what === t; })) faults.push({ what: t }); };
  window.addEventListener('error', function (e) { add(e.target && e.target !== window ? 'A file is missing: ' + (e.target.src || e.target.href || '').split('/').pop() : 'Script error: ' + e.message); }, true);
  var name = function (e) { return '"' + (e.textContent || e.getAttribute('alt') || e.tagName).replace(/\s+/g, ' ').trim().slice(0, 50) + '"'; };
  var seen = function (e) { var s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 1 && r.height > 1; };
  /* a scrollbar 17 pixels wide, as on Windows, also where the browser would only lay a thin one over the page */
  var bar = document.createElement('style'); bar.textContent = 'html{overflow-y:scroll}::-webkit-scrollbar{width:17px;height:17px}::-webkit-scrollbar-thumb{background:#888}'; document.head.appendChild(bar);
  window.addEventListener('load', function () {
    var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    ready.then(function () { setTimeout(function () {
      var W = document.documentElement.clientWidth, body = document.body;
      Array.prototype.forEach.call(document.images, function (i) { i.loading = 'eager'; });
      /* what reaches over the right edge: the innermost part is named, because its parents only follow it */
      var every = Array.prototype.filter.call(body.querySelectorAll('*'), function (e) { return seen(e) && !e.closest('.skip,.sr,.trap'); });
      var kept = function (e) { for (var p = e.parentElement; p && p !== body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return true; return false; };
      var over = every.filter(function (e) { return e.getBoundingClientRect().right > W + 1 && !kept(e); }), inner = over.filter(function (e) { return !over.some(function (o) { return o !== e && e.contains(o); }); });
      var what = function (e) { return '<' + e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? ' ' + e.className.split(' ')[0] : '') + '> ' + name(e); };
      if (document.documentElement.scrollWidth > W + 1) add('The page has a sideways scrollbar, it is ' + (document.documentElement.scrollWidth - W) + ' pixels too wide' + (inner[0] ? ', because of ' + what(inner[0]) : ''));
      inner.slice(0, 5).forEach(function (e) { if (!/^(H[1-4]|P|LI|A|BUTTON|LABEL|T[DH]|D[TD]|SUMMARY)$/.test(e.tagName)) add('Reaches over the right edge: ' + what(e)); });
      every.forEach(function (e) { var s = getComputedStyle(e); if (/^(TEXTAREA|SELECT|IFRAME|OBJECT)$/.test(e.tagName)) return; if (/auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1) add('This part has its own sideways scrollbar: ' + what(e)); if (/auto|scroll/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1) add('This part has its own scrollbar: ' + what(e)); });
      var main = body.querySelector('.hero .btn'), stay = body.querySelector('.stay'), H = window.innerHeight;
      if (main && H >= 480 && main.getBoundingClientRect().bottom > H && !(stay && seen(stay))) add('The main button of the first screen stands below the edge of a window ' + window.innerWidth + ' by ' + H + ': shorten the headline or the text under it');
      var texts = Array.prototype.filter.call(body.querySelectorAll('h1,h2,h3,h4,p,li,a,button,label,td,th,dt,dd,summary,.headline'), function (e) { return seen(e) && (e.textContent || '').trim(); });
      texts.forEach(function (e) {
        var r = e.getBoundingClientRect(), s = getComputedStyle(e);
        if (r.right > W + 1 && s.position !== 'absolute' && !e.closest('.skip')) add('Cut off at the right: ' + name(e));
        if ((s.overflowX === 'hidden' && e.scrollWidth > e.clientWidth + 2) || (s.overflowY === 'hidden' && e.scrollHeight > e.clientHeight + 4)) add('Text does not fit its box: ' + name(e));
      });
      /* overlap: only the innermost pieces of text, compared with what follows them */
      var leaf = texts.filter(function (e) { return !texts.some(function (o) { return o !== e && e.contains(o); }) && !e.closest('header,.skip') && getComputedStyle(e).position === 'static'; }).slice(0, 400).map(function (e) { return [e, e.getBoundingClientRect()]; });
      for (var i = 0; i < leaf.length; i++) for (var j = i + 1; j < Math.min(leaf.length, i + 30); j++) { var a = leaf[i][1], b = leaf[j][1], x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (x > 4 && y > 6) add('Texts lie over each other: ' + name(leaf[i][0]) + ' and ' + name(leaf[j][0])); }
      Array.prototype.forEach.call(body.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary'), function (e) {
        if (!seen(e) || e.closest('.skip')) return; var r = e.getBoundingClientRect();
        if (e.tabIndex < 0 && !e.closest('[aria-hidden]')) add('Cannot be reached with the keyboard: ' + name(e));
        if ((e.tagName === 'BUTTON' || /button|btn/.test(e.className)) && (r.height < 24 || r.width < 24)) add('Too small to tap: ' + name(e));
      });
      setTimeout(function () {
        Array.prototype.forEach.call(document.images, function (i) { if (i.complete && !i.naturalWidth) add('A picture does not load: ' + (i.getAttribute('src') || '')); });
        parent.postMessage({ measured: faults }, location.origin);
      }, 350);
    }, 120); });
  });
})();
