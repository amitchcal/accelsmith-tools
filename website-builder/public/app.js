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

  /* the site at three widths, made smaller so that everything fits the row. The page inside has no scrollbar: it would take width away */
  var pick = d.getElementById('page-pick'), base = pick && pick.dataset.base, views = d.querySelector('.views');
  function fit() {
    var room = views.clientWidth - 1, mode = views.dataset.mode || 'all', figs = all('figure', views), row = mode === 'all' && room >= 700, gap = 18, tall = Math.round(Math.max(420, Math.min(960, window.innerHeight * 0.78)));
    figs.forEach(function (f) { f.hidden = mode !== 'all' && f.dataset.w !== mode; });
    figs.forEach(function (f) {
      var w = +f.dataset.w, share = { 360: 0.22, 768: 0.31, 1280: 0.47 }[w], shown = Math.floor(Math.min(w + 2, row ? (room - 2 * gap) * share : room)), k = (shown - 2) / w, box = f.querySelector('.frame'), i = f.querySelector('iframe');
      if (shown < 40) return;
      box.style.width = shown + 'px'; box.style.height = tall + 'px'; i.style.width = w + 'px'; i.style.height = Math.ceil((tall - 2) / k) + 'px'; i.style.transform = 'scale(' + k + ')';
    });
  }
  function bare(i) { try { var x = i.contentDocument, s = x.createElement('style'); s.textContent = 'html{scrollbar-width:none!important}html::-webkit-scrollbar{display:none}'; x.head.appendChild(s); } catch (e) { /* another site was opened inside */ } }
  if (pick && views) {
    fit(); window.addEventListener('resize', fit); if (window.ResizeObserver) { var last = 0; new ResizeObserver(function () { if (views.clientWidth !== last) { last = views.clientWidth; fit(); } }).observe(views); }
    all('iframe', views).forEach(function (i) { i.addEventListener('load', function () { bare(i); }); bare(i); });
    all('[data-mode]').forEach(function (b) { if (b === views) return; b.addEventListener('click', function () { views.dataset.mode = b.dataset.mode; all('.modes [data-mode]').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); }); fit(); }); });
    pick.addEventListener('change', function () { var to = base + pick.value.slice(1); all('iframe', views).forEach(function (i) { i.src = to; }); d.getElementById('page-open').href = to; });
  }

  /* measuring: every page is opened once at each width, in this browser, three at a time.
     1093 and 911 are a 1366 screen at 125% and 150%; 1536 and 1280 are a 1920 screen at the same settings. The heights are what the browser leaves there */
  var go = d.getElementById('measure');
  if (go) go.addEventListener('click', async function () {
    var pages = JSON.parse(go.dataset.pages), sizes = [[360, 640], [768, 950], [911, 400], [1093, 500], [1280, 551], [1366, 633], [1536, 730], [1920, 950]], widths = sizes.map(function (x) { return x[0]; }), faults = [], said = d.getElementById('measured'), n = 0, box = d.createElement('div'), jobs = [];
    box.setAttribute('aria-hidden', 'true'); box.style.cssText = 'position:fixed;left:-9000px;top:0;width:1920px;height:950px;overflow:hidden'; d.body.appendChild(box); go.disabled = true;
    sizes.forEach(function (z) { pages.forEach(function (p) { jobs.push([z[0], p, z[1]]); }); });
    var all_ = jobs.length, run = async function () {
      for (var j = jobs.shift(); j; j = jobs.shift()) {
        var w = j[0], p = j[1], got = await one(w, p, j[2]); said.textContent = 'Looked at ' + (++n) + ' of ' + all_;
        got.forEach(function (x) { faults.push({ page: p, width: w, what: x.what }); });
      }
    };
    function one(w, p, h) {
      var f = d.createElement('iframe'); f.tabIndex = -1; f.style.cssText = 'position:absolute;left:0;top:0;border:0;width:' + w + 'px;height:' + h + 'px'; box.appendChild(f);
      return new Promise(function (ok) { var t = setTimeout(function () { off([{ what: 'The page did not finish loading' }]); }, 20000), on = function (e) { if (e.source === f.contentWindow && e.origin === location.origin && e.data && e.data.measured) off(e.data.measured); }, off = function (v) { clearTimeout(t); window.removeEventListener('message', on); f.remove(); ok(v); }; window.addEventListener('message', on); f.src = go.dataset.base + p.slice(1) + '?measure=1'; });
    }
    said.textContent = 'Looking at ' + pages.length + ' pages at ' + widths.length + ' widths'; await Promise.all([run(), run(), run()]);
    box.remove(); faults.sort(function (a, b) { return a.page < b.page ? -1 : a.page > b.page ? 1 : a.width - b.width; });
    fetch(go.dataset.to, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pages: pages.length, widths: widths, faults: faults }) }).then(function (r) { if (r.ok) location.reload(); else said.textContent = 'The result could not be saved.'; });
  });
})();
