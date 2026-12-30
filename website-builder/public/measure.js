// Runs inside a page of the client's site while the builder measures it. It is never part of the finished site.
(function () {
  'use strict';
  var faults = [], add = function (t) { if (faults.length < 25 && !faults.some(function (f) { return f.what === t; })) faults.push({ what: t }); };
  window.addEventListener('error', function (e) { add(e.target && e.target !== window ? 'A file is missing: ' + (e.target.src || e.target.href || '').split('/').pop() : 'Script error: ' + e.message); }, true);
  var name = function (e) { return '"' + (e.textContent || e.getAttribute('alt') || e.tagName).replace(/\s+/g, ' ').trim().slice(0, 50) + '"'; };
  var seen = function (e) { var s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 1 && r.height > 1; };
  window.addEventListener('load', function () {
    var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    ready.then(function () { setTimeout(function () {
      var W = document.documentElement.clientWidth, body = document.body;
      Array.prototype.forEach.call(document.images, function (i) { i.loading = 'eager'; });
      if (document.documentElement.scrollWidth > W + 1) add('The page can be pushed sideways by ' + (document.documentElement.scrollWidth - W) + ' pixels');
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
