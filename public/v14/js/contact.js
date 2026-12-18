/* /contact: the "Start here" request form.
   Every question is in the page; this script shows one at a time, keeps the answers, reads them back and sends them.
   Routes (the server's request types, usable as /contact?route=KEY): project, discovery, files, bug, support, assets.
   Keys: 1 to 6 pick a route, A to E pick an answer, Enter continues (Ctrl or Cmd + Enter in a long answer).
   Sending: POST /api/requests with { type, typeLabel, name, email, company, page, brief, stage, budget, timeline,
   currency, fileList }. The reply gives the reference and one upload address per file; each file then goes straight
   to private storage. The bot check (botid.js) and the analytics event (site.js) attach themselves to fetch. */
(function () {
  'use strict';
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  var panel = $('[data-bbc-panel]');
  if (!panel) return;

  var FLOWS = {
    project: ['type', 'build', 'stage', 'budget', 'when', 'share', 'name', 'email', 'company', 'review'],
    discovery: ['type', 'build', 'stage', 'budget', 'when', 'share', 'name', 'email', 'company', 'review'],
    other: ['type', 'tell', 'share', 'name', 'email', 'company', 'review']
  };
  var ROUTES = ['project', 'discovery', 'files', 'bug', 'support', 'assets'];
  var SECTION = { type: 'type', tell: 'details', share: 'files', name: 'you', email: 'you', company: 'you', review: 'review' };
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var FILE_RE = /\.(pdf|docx?|xlsx?|pptx?|csv|txt|log|md|png|jpe?g|gif|webp|heic|svg|mp4|mov|webm|zip|fig|key|pages|numbers)$/i;
  var MAX_FILES = 5, MAX_BYTES = 25 * 1024 * 1024;
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var S = { route: '', i: 0, ans: {}, files: [], toReview: false, sending: false, sent: false };

  var q = {};
  $$('.cq', panel).forEach(function (el) { q[el.getAttribute('data-q')] = el; });
  var bars = $('[data-bars]', panel), count = $('[data-count]', panel);
  var btnBack = $('[data-back]', panel), btnNext = $('[data-next]', panel), btnSend = $('[data-send]', panel);
  var done = $('[data-done]', panel), sendErr = $('[data-send-err]', panel);
  var fileInput = $('#c-files'), drop = $('[data-drop]', panel), fileList = $('[data-files]', panel), fileRow = $('[data-file-row]', panel);

  function flow() { return S.route ? (FLOWS[S.route] || FLOWS.other) : ['type']; }
  function key() { return flow()[S.i]; }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function kind(k) {
    if (k === 'type') return 'pick';
    if (k === 'stage' || k === 'budget' || k === 'when') return 'choice';
    if (k === 'build' || k === 'tell') return 'text';
    if (k === 'name' || k === 'email' || k === 'company') return 'input';
    return k;                                                                  // share, review
  }
  function section(k) { return SECTION[k] || (S.route === 'discovery' ? 'discovery' : 'project'); }
  function cur() { return document.documentElement.getAttribute('data-cur') === 'gbp' ? 'gbp' : 'usd'; }
  function field(k) { return q[k] && $('.cfield', q[k]); }
  function val(k) {
    if (k === 'build' || k === 'tell') return S.ans.brief || '';
    return S.ans[k] || '';
  }

  /* ---------- show the current step ---------- */
  function render(moved) {
    var f = flow(), k = key(), kd = kind(k);
    panel.setAttribute('data-route', S.route);
    panel.setAttribute('data-kind', kd);
    panel.setAttribute('data-hint', kd === 'choice' ? 'choice' + $$('.crow', q[k]).length : (kd === 'share' || kd === 'review') ? '' : kd);

    Object.keys(q).forEach(function (name) {
      var on = name === k;
      q[name].hidden = !on;
      q[name].classList.toggle('is-in', on && !!moved);
    });
    $$('[data-lbl]', panel).forEach(function (el) { el.hidden = el.getAttribute('data-lbl') !== section(k); });

    // the count only once a route is chosen: the number of steps depends on it
    count.hidden = !S.route;
    $('[data-n]', count).textContent = two(S.i + 1);
    $('[data-t]', count).textContent = two(f.length);
    var n = S.route ? f.length : 1;
    if (bars.children.length !== n) { bars.textContent = ''; for (var b = 0; b < n; b++) bars.appendChild(document.createElement('i')); }
    $$('i', bars).forEach(function (el, j) {
      el.className = !S.route ? 'is-open' : j < S.i ? 'is-done' : j === S.i ? 'is-now' : '';
    });

    $$('[data-route-pick]', panel).forEach(function (t) { t.setAttribute('aria-pressed', String(t.getAttribute('data-route-pick') === S.route)); });
    if (kd === 'choice') $$('.crow', q[k]).forEach(function (r) { r.setAttribute('aria-pressed', String(optVal(r) === S.ans[k] || optVal(r, true) === S.ans[k])); });
    if (kd === 'text' || kd === 'input') { var fl = field(k); if (fl.value !== val(k)) fl.value = val(k); }
    if (k === 'review') fillReview();

    btnBack.hidden = S.i === 0;
    btnNext.hidden = kd === 'pick' || kd === 'review';
    btnSend.hidden = kd !== 'review';
    if (kd !== 'review') sendErr.hidden = true;
    if (moved) place(k, kd);
  }

  // keep the new question in view, and put the cursor in the field on a desktop
  function place(k, kd) {
    var top = panel.getBoundingClientRect().top;
    if (top < 84) window.scrollBy({ top: top - 96, behavior: calm ? 'auto' : 'smooth' });
    var wide = window.innerWidth > 820 && window.matchMedia('(pointer: fine)').matches;
    var target = wide && (kd === 'text' || kd === 'input') ? field(k) : $('.cq-h', q[k]);
    try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); }
  }

  function go(i) {
    S.i = Math.max(0, Math.min(flow().length - 1, i));
    render(true);
  }

  /* ---------- moving on ---------- */
  function keep() {                                                          // save what is typed in the current step
    var k = key(), kd = kind(k);
    if (kd === 'text') S.ans.brief = field(k).value.trim();
    if (kd === 'input') S.ans[k] = field(k).value.trim();
  }
  function check() {
    var k = key();
    var bad = (k === 'name' && !S.ans.name) || (k === 'email' && !EMAIL_RE.test(S.ans.email || ''));
    if (k === 'name' || k === 'email') {
      var fl = field(k), msg = $('[data-need="' + k + '"]', panel);
      fl.setAttribute('aria-invalid', bad ? 'true' : 'false');
      if (bad) fl.setAttribute('aria-describedby', msg.id || (msg.id = 'c-need-' + k)); else fl.removeAttribute('aria-describedby');
      msg.hidden = !bad;
      if (bad) fl.focus();
    }
    return !bad;
  }
  function next() {
    if (S.sending) return;
    keep();
    if (!check()) return;
    var f = flow();
    if (S.toReview) { S.toReview = false; go(f.indexOf('review')); return; }
    go(S.i + 1);
  }
  function back() { keep(); S.toReview = false; go(S.i - 1); }

  function pickRoute(r) {
    if (ROUTES.indexOf(r) < 0) return;
    var was = S.route;
    S.route = r;
    if (was && was !== r) S.toReview = false;
    if (S.toReview && was === r) { S.toReview = false; go(flow().indexOf('review')); return; }
    S.toReview = false;
    go(1);
  }

  function optVal(btn, other) {
    if (btn.hasAttribute('data-opt')) return btn.getAttribute('data-opt');
    var c = other ? (cur() === 'gbp' ? 'usd' : 'gbp') : cur();
    return btn.getAttribute('data-opt-' + c);
  }
  function pickOpt(btn) {
    var k = key();
    S.ans[k] = optVal(btn);
    if (k === 'budget') S.ans.currency = cur().toUpperCase();
    $$('.crow', q[k]).forEach(function (r) { r.setAttribute('aria-pressed', String(r === btn)); });
    setTimeout(next, calm ? 0 : 160);                                        // a moment to see the tick
  }

  /* ---------- files ---------- */
  function fileErr(which) { $$('[data-file-err]', panel).forEach(function (el) { el.hidden = el.getAttribute('data-file-err') !== which; }); }
  function addFiles(list) {
    var err = '';
    Array.prototype.forEach.call(list || [], function (file) {
      if (S.files.some(function (x) { return x.name === file.name && x.size === file.size; })) return;
      if (S.files.length >= MAX_FILES) { err = 'max'; return; }
      if (file.size > MAX_BYTES) { err = 'size'; return; }
      if (!FILE_RE.test(file.name)) { err = 'type'; return; }
      S.files.push(file);
    });
    fileErr(err);
    drawFiles();
  }
  function drawFiles() {
    fileList.textContent = '';
    S.files.forEach(function (file, j) {
      var li = fileRow.content.firstElementChild.cloneNode(true);
      $('.cfile-n', li).textContent = file.name;
      $('.cfile-x', li).addEventListener('click', function () { S.files.splice(j, 1); fileErr(''); drawFiles(); fileInput.focus(); });
      fileList.appendChild(li);
    });
  }
  fileInput.addEventListener('change', function () { addFiles(fileInput.files); fileInput.value = ''; });
  ['dragenter', 'dragover'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('is-over'); }); });
  ['dragleave', 'drop'].forEach(function (t) { drop.addEventListener(t, function () { drop.classList.remove('is-over'); }); });
  drop.addEventListener('drop', function (e) { e.preventDefault(); addFiles(e.dataTransfer && e.dataTransfer.files); });

  /* ---------- read it back ---------- */
  function fillReview() {
    var f = flow();
    $$('[data-rv]', panel).forEach(function (row) {
      var k = row.getAttribute('data-rv'), text;
      row.hidden = f.indexOf(k) < 0;
      text = k === 'share' ? S.files.map(function (x) { return x.name; }).join('\n') : val(k);
      $('[data-a]', row).textContent = text;
      row.classList.toggle('is-empty', !text);
    });
  }

  /* ---------- send ---------- */
  function typeLabel() {
    var t = $('[data-route-pick="' + S.route + '"] b', panel);
    return t ? t.textContent : S.route;
  }
  function send() {
    if (S.sending || S.sent) return;
    if (!S.ans.name || !EMAIL_RE.test(S.ans.email || '')) { go(flow().indexOf(!S.ans.name ? 'name' : 'email')); check(); return; }
    var f = flow(), body = {
      type: S.route, typeLabel: typeLabel(), name: S.ans.name, email: S.ans.email, company: S.ans.company || '',
      page: location.href,
      fileList: S.files.map(function (x) { return { name: x.name, size: x.size, type: x.type || '' }; })
    };
    if (S.ans.brief) body.brief = S.ans.brief;
    if (f.indexOf('stage') > -1 && S.ans.stage) body.stage = S.ans.stage;
    if (f.indexOf('budget') > -1 && S.ans.budget) { body.budget = S.ans.budget; body.currency = S.ans.currency || cur().toUpperCase(); }
    if (f.indexOf('when') > -1 && S.ans.when) body.timeline = S.ans.when;

    S.sending = true;
    panel.classList.add('is-sending');
    btnSend.disabled = btnBack.disabled = true;
    sendErr.hidden = true;
    var files = S.files.slice();
    window.fetch('/api/requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok && j && j.ok !== false && !j.error, j: j || {} }; }); })
      .then(function (x) {
        if (!x.ok) { fail(x.j.error); return; }
        var ups = Array.isArray(x.j.uploads) ? x.j.uploads : [], failed = [];
        return ups.reduce(function (p, u, j) {
          return p.then(function () {
            var file = files[j];
            if (!file || !u || !u.url) return;
            return window.fetch(u.url, { method: 'PUT', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file })
              .then(function (r) { if (!r.ok) failed.push(file.name); })
              .catch(function () { failed.push(file.name); });
          });
        }, Promise.resolve()).then(function () { sent(x.j.ref, failed); });
      })
      .catch(function () { fail(''); });
  }
  var plainErr = $('[data-err-msg]', panel).textContent;
  function fail(msg) {
    S.sending = false;
    panel.classList.remove('is-sending');
    btnSend.disabled = btnBack.disabled = false;
    $('[data-err-msg]', panel).textContent = msg ? String(msg) : plainErr;     // the server's own words when it gives them
    sendErr.hidden = false;
    btnSend.focus();
  }
  function sent(ref, failed) {
    S.sending = false; S.sent = true;
    panel.classList.remove('is-sending');
    btnSend.disabled = btnBack.disabled = false;
    $('[data-done-name]', panel).textContent = S.ans.name.split(/\s+/)[0];
    var line = $('[data-ref-line]', panel);
    $('[data-ref]', panel).textContent = ref || '';
    line.hidden = !ref;
    $('[data-up-names]', panel).textContent = failed.join(', ');
    $('[data-up-fail]', panel).hidden = !failed.length;
    panel.classList.add('is-done');
    done.hidden = false;
    var top = panel.getBoundingClientRect().top;
    if (top < 84) window.scrollBy({ top: top - 96, behavior: calm ? 'auto' : 'smooth' });
    try { done.focus({ preventScroll: true }); } catch (e) { done.focus(); }
  }
  function restart() {
    S.route = ''; S.i = 0; S.ans = {}; S.files = []; S.toReview = false; S.sent = false;
    $$('.cfield', panel).forEach(function (el) { el.value = ''; el.removeAttribute('aria-invalid'); });
    $$('[data-need]', panel).forEach(function (el) { el.hidden = true; });
    fileErr(''); drawFiles();
    done.hidden = true;
    panel.classList.remove('is-done');
    render(true);
  }

  /* ---------- wiring ---------- */
  panel.addEventListener('click', function (e) {
    var t = e.target.closest('button');
    if (!t || !panel.contains(t)) return;
    if (t.hasAttribute('data-route-pick')) pickRoute(t.getAttribute('data-route-pick'));
    else if (t.classList.contains('crow')) pickOpt(t);
    else if (t.hasAttribute('data-next')) next();
    else if (t.hasAttribute('data-back')) back();
    else if (t.hasAttribute('data-restart')) restart();
    else if (t.hasAttribute('data-edit')) {
      var k = t.getAttribute('data-edit');
      S.toReview = true;
      go(flow().indexOf(k));
    }
  });
  panel.addEventListener('submit', function (e) {
    e.preventDefault();
    if (key() === 'review') send(); else next();
  });
  panel.addEventListener('input', function (e) {
    if (e.target.getAttribute('aria-invalid') === 'true') {
      e.target.removeAttribute('aria-invalid');
      var k = key(), msg = $('[data-need="' + k + '"]', panel);
      if (msg) msg.hidden = true;
    }
  });

  window.addEventListener('keydown', function (e) {
    if (S.sent || S.sending || e.altKey || e.isComposing || e.defaultPrevented) return;
    var h = document.documentElement;                                        // the coffee window, Harvey or the menu is open
    if (document.querySelector('.bbk.is-open') || h.classList.contains('bbh-on') || h.classList.contains('bbn-on')) return;
    var r = panel.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return;                  // the form is off screen
    var t = e.target, tag = t && t.tagName;
    var typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable);
    if (typing && !panel.contains(t)) return;                                // typing somewhere else on the page
    var kd = kind(key());
    if (e.key === 'Enter') {
      if (tag === 'BUTTON' || tag === 'A') return;                           // the focused control acts on its own
      if (tag === 'INPUT' && t.type === 'file') return;
      if (tag === 'TEXTAREA' && !(e.metaKey || e.ctrlKey)) return;           // Enter is a new line in the long answer
      if (kd === 'pick' || kd === 'choice' || kd === 'review') return;
      e.preventDefault(); next(); return;
    }
    if (typing || e.metaKey || e.ctrlKey || e.key.length !== 1) return;
    if (kd === 'pick') {
      var n = parseInt(e.key, 10);
      if (n >= 1 && n <= ROUTES.length) { e.preventDefault(); pickRoute(ROUTES[n - 1]); }
    } else if (kd === 'choice') {
      var rows = $$('.crow', q[key()]), j = 'abcde'.indexOf(e.key.toLowerCase());
      if (j > -1 && j < rows.length) { e.preventDefault(); pickOpt(rows[j]); }
    }
  });

  // a route chosen elsewhere on the site: /contact?route=discovery
  var pre = '';
  try { pre = (new URLSearchParams(location.search).get('route') || '').toLowerCase(); } catch (e) {}
  if (ROUTES.indexOf(pre) > -1) { S.route = pre; S.i = 1; }
  render(false);
})();
