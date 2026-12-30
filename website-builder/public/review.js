// Lets the client tap a part of the first version and write what should change. Loaded only in the review copy, never in the finished site.
(function () {
  'use strict';
  var d = document, here = location.pathname.split('/'), base = here.slice(0, 3).join('/'), page = '/' + here.slice(3).join('/'), on = false, target = null;
  var el = function (t, c, x) { var e = d.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
  var bar = el('div', 'rv-bar'), info = el('span', '', 'First version. Nothing is online yet.'), sw = el('button', 'rv-btn', 'Write a note'); sw.type = 'button'; sw.setAttribute('aria-pressed', 'false'); bar.appendChild(info); bar.appendChild(sw); d.body.appendChild(bar);
  var box = el('form', 'rv-box'); box.hidden = true;
  box.innerHTML = '<p class="rv-where"></p><label for="rv-want">What should be different here?</label><textarea id="rv-want" rows="4" maxlength="1000" required></textarea><label for="rv-name">Your name</label><input id="rv-name" maxlength="80" autocomplete="name"><p role="status" class="rv-said"></p><button class="rv-btn rv-main">Send this note</button> <button type="button" class="rv-btn rv-close">Close</button>';
  d.body.appendChild(box);
  var want = box.querySelector('#rv-want'), who = box.querySelector('#rv-name'), said = box.querySelector('.rv-said'); try { who.value = localStorage.getItem('rv-name') || ''; } catch (e) { /* not kept */ }
  function mode(v) { on = v; d.documentElement.classList.toggle('rv-on', v); sw.textContent = v ? 'Stop' : 'Write a note'; sw.setAttribute('aria-pressed', v); info.textContent = v ? 'Tap the part of the page that should change.' : 'First version. Nothing is online yet.'; if (!v) shut(); }
  function shut() { box.hidden = true; if (target) target.classList.remove('rv-picked'); target = null; }
  function open(s) { shut(); target = s; s.classList.add('rv-picked'); var h = s.querySelector('h1,h2,h3'); box.querySelector('.rv-where').textContent = h ? h.textContent : 'This part of the page'; said.textContent = ''; box.hidden = false; want.focus(); }
  sw.addEventListener('click', function () { mode(!on); });
  box.querySelector('.rv-close').addEventListener('click', shut);
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (!box.hidden) shut(); else if (on) mode(false); } });
  d.addEventListener('click', function (e) { if (!on || bar.contains(e.target) || box.contains(e.target)) return; e.preventDefault(); e.stopPropagation(); open(e.target.closest('section,header,footer,nav') || d.querySelector('main')); }, true);
  box.addEventListener('submit', function (e) {
    e.preventDefault(); try { localStorage.setItem('rv-name', who.value); } catch (x) { /* not kept */ }
    fetch(base + '/point', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ page: page, section: target.id || target.tagName.toLowerCase(), about: box.querySelector('.rv-where').textContent, want: want.value, name: who.value }) }).then(function (r) { return r.json(); }).then(function (r) { said.textContent = r.message; if (r.ok) { want.value = ''; setTimeout(shut, 1500); } }).catch(function () { said.textContent = 'This note was not sent. Please try again, or write it in a message.'; });
  });
})();
