/* Harvey: the site's chat window (from the design export's chat.js). Text only; voice stays on the earlier design.
   Opened by the chat button in the corner, every "Ask Harvey" link or [data-bb-chat] button, and window.BBChat.open(question)
   (the home page's "What I build" list asks about each item). Built outside the page's own layout, so it works the same
   on every page. On a desktop it is a panel docked in the corner and the page stays usable; on a phone it takes the whole screen.

   Connected to the site's assistant at BB_CHAT.endpoint (/api/chat, src/app/api/chat/route.ts). It sends
   { session, page, messages: [{ role: 'user' | 'assistant', text }] } and gets back { reply, actions, known, limited, gate }.
   Actions the server can return: go_to (move to a page or a section), book_coffee (opens the coffee window),
   open_request (the request form on /contact) and report (a first look, shown as a card). When the server asks for the
   visitor's details (gate), a small form sends a six-digit code to their email (/api/visitor/code) and checks it
   (/api/visitor), then the last question is asked again. The session id is shared with the earlier design's assistant
   (localStorage toto:sid), so the server's limits and logs follow one conversation. */
(function () {
  'use strict';
  var CHAT = window.BB_CHAT || { endpoint: '/api/chat' };
  var ICON = {"close": "M180.1 208.4 L208.4 180.1 L148.3 120.0 L208.4 59.9 L180.1 31.6 L120.0 91.7 L59.9 31.6 L31.6 59.9 L91.7 120.0 L31.6 180.1 L59.9 208.4 L120.0 148.3Z", "send": "M14.0 92.0 L222.0 18.0 L89.6 137.6ZM222.0 18.0 L148.0 226.0 L102.4 150.4Z", "arrow-right": "M30.0 104.0 L30.0 136.0 L125.0 136.0 L125.0 195.0 L215.0 120.0 L125.0 45.0 L125.0 104.0Z", "chat": "M218.7 35.0 L217.1 32.9 L215.0 31.3 L212.6 30.3 L210.0 30.0 L30.0 30.0 L27.4 30.3 L25.0 31.3 L22.9 32.9 L21.3 35.0 L20.3 37.4 L20.0 40.0 L20.0 160.0 L20.3 162.6 L21.3 165.0 L22.9 167.1 L25.0 168.7 L27.4 169.7 L30.0 170.0 L60.0 170.0 L60.0 220.0 L114.2 170.0 L210.0 170.0 L212.6 169.7 L215.0 168.7 L217.1 167.1 L218.7 165.0 L219.7 162.6 L220.0 160.0 L220.0 40.0 L219.7 37.4ZM180.0 72.0 L180.0 88.0 L60.0 88.0 L60.0 72.0ZM140.0 112.0 L140.0 128.0 L60.0 128.0 L60.0 112.0Z"};
  var KEY = 'bb-harvey-1', MAX = 1000;
  var root = null, log = null, field = null, lastFocus = null;
  var st = { open: false, busy: false, msgs: [] };

  var COFFEE = { label: 'Grab a coffee', book: 1 }, START = { label: 'Start here', href: '/contact' };
  // Questions to start with: they go to the assistant like anything typed.
  var STARTERS = ['What does Ben build?', 'What does it cost?', 'Where do I start?', 'Can I talk to Ben?'];
  var HELLO = { who: 'h', text: 'I\'m Harvey, the assistant Ben built for this site. Ask me about the work, the method or what it costs.' };
  var FAILED = { who: 'h', text: 'I couldn\'t get an answer just now. Try again in a moment, or leave Ben a note.', acts: [START, COFFEE] };
  // Names the assistant may use for parts of the home page, and the section each one is on this design.
  var SECTIONS = { pricing: 'pricing', testimonials: 'testimonials', work: 'work', method: 'method', 'method-stack': 'method', contact: 'ask', about: 'about', journal: 'ask' };
  var PAGE_NAMES = { '/': 'the home page', '/work': 'the work', '/method': 'the method', '/contact': 'Start here', '/journal': 'Notes', '/first-read': 'the first read', '/one-percent': 'what 1% is worth', '/about': 'About', '/founders': 'For founders' };
  var SID = 'toto:sid', gate = null;

  function session() {
    var id = null;
    try { id = localStorage.getItem(SID); } catch (e) {}
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
      id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
      try { localStorage.setItem(SID, id); } catch (e) {}
    }
    return id;
  }
  function icon(name, size) { return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 240 240" aria-hidden="true" style="display:block;fill:currentColor;fill-rule:evenodd"><path d="' + ICON[name] + '"></path></svg>'; }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // Harvey's words as paragraphs, and lines that start with a bullet (· • - *) as a list with the site's red squares.
  // Every line is escaped first: no markup from a message is ever used.
  var BULLET = /^\s*[·•*-]\s+/;
  function rich(t) {
    var out = '', list = false;
    String(t).split('\n').forEach(function (ln) {
      if (BULLET.test(ln)) { if (!list) { out += '<ul>'; list = true; } out += '<li>' + esc(ln.replace(BULLET, '')) + '</li>'; return; }
      if (list) { out += '</ul>'; list = false; }
      if (ln.trim()) out += '<p>' + esc(ln) + '</p>';
    });
    return out + (list ? '</ul>' : '');
  }
  // the pen note's drawn arrow, pointing down at the questions
  var PEN = '<svg viewBox="0 0 44 44" aria-hidden="true"><path d="M42 6 C 26 6, 12 14, 7 38"></path><path d="M7 40 L1 29"></path><path d="M7 40 L15 30"></path></svg>';
  function phone() { return window.innerWidth <= 820; }
  function calm() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }

  // the conversation follows the visitor from page to page for as long as the tab is open
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify({ open: st.open && !phone(), msgs: st.msgs.slice(-40) })); } catch (e) {} }
  function load() { try { var d = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (d && d.msgs && d.msgs.length) { st.msgs = d.msgs; return !!d.open; } } catch (e) {} return false; }

  function build() {
    root = document.createElement('section'); root.className = 'bbh';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Chat with Harvey');
    root.innerHTML =
      '<header class="bbh-head">' +
        '<span class="bbh-id"><span class="bbh-name">Harvey<i></i></span><span class="bbh-role">Ben\'s AI assistant</span></span>' +
        '<button type="button" class="bbh-new" data-act="new">Start over</button>' +
        '<button type="button" class="bbh-x" data-act="close" aria-label="Close the chat">' + icon('close', 14) + '</button>' +
      '</header>' +
      '<div class="bbh-log" role="log" aria-live="polite" tabindex="-1"></div>' +
      '<form class="bbh-form" novalidate>' +
        '<label class="bbh-sr" for="bbh-field">Your message to Harvey</label>' +
        '<div class="bbh-box">' +
          '<textarea id="bbh-field" class="bbh-field" rows="1" maxlength="' + MAX + '" placeholder="Ask Harvey anything" autocomplete="off"></textarea>' +
          '<button type="submit" class="bbh-send" aria-label="Send" disabled>' + icon('send', 17) + '</button>' +
        '</div>' +
      '</form>' +
      '<p class="bbh-foot">Harvey is AI and can get things wrong. For anything that matters, ask Ben.</p>';
    log = root.querySelector('.bbh-log'); field = root.querySelector('.bbh-field');
    root.addEventListener('click', onClick);
    root.addEventListener('submit', function (e) { e.preventDefault(); send(field.value); });
    root.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      else if (e.key === 'Enter' && e.target === field && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(field.value); }
      else if (e.key === 'Tab' && phone()) trap(e);
    });
    field.addEventListener('input', grow);
    document.body.appendChild(root);
  }
  // full-screen on a phone, so Tab stays inside it
  function trap(e) {
    var f = Array.prototype.slice.call(root.querySelectorAll('button, textarea, a[href]')).filter(function (x) { return !x.disabled && x.offsetParent !== null; });
    if (!f.length) return;
    // move focus here rather than leave it to the browser (Safari's Tab skips buttons and links, and would leave the window)
    var i = f.indexOf(document.activeElement);
    e.preventDefault();
    f[i < 0 ? (e.shiftKey ? f.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
  }
  function grow() {
    field.style.height = 'auto'; field.style.height = Math.min(field.scrollHeight, 132) + 'px';
    root.querySelector('.bbh-send').disabled = st.busy || !field.value.trim();
  }
  function theme() {
    // follow the page's light or dark theme: its colours live on the layout root, which this window sits outside
    if (!root) return;
    var cs = getComputedStyle(document.documentElement);
    ['--pg', '--ink', '--mute', '--line', '--pnl', '--pnl2', '--bb-signal'].forEach(function (v) { var val = cs.getPropertyValue(v); if (val) root.style.setProperty(v, val.trim()); });
  }
  function draw() {
    var h = '', started = false, i, m, k;
    for (i = 0; i < st.msgs.length; i++) if (st.msgs[i].who === 'u') started = true;
    for (i = 0; i < st.msgs.length; i++) {
      m = st.msgs[i];
      if (m.who === 'nav') { h += '<p class="bbh-nav">' + esc(m.text) + '</p>'; continue; }
      // Harvey's words sit straight on the page, and his first line is the window's opening until something is asked
      h += m.who === 'u' ? '<div class="bbh-msg bbh-you"><span class="bbh-sr">You: </span><p>' + esc(m.text).replace(/\n/g, '<br>') + '</p>'
                         : '<div class="bbh-msg bbh-him' + (!started && i === 0 ? ' bbh-hello' : '') + '"><span class="bbh-sr">Harvey: </span><div class="bbh-say">' + rich(m.text) + '</div>';
      if (m.report) h += report(m.report);
      if (m.acts && m.acts.length) {
        h += '<div class="bbh-acts">';
        for (k = 0; k < m.acts.length; k++) h += m.acts[k].book ? '<button type="button" class="bbh-act" data-act="book">' + esc(m.acts[k].label) + icon('arrow-right', 10) + '</button>' : '<a class="bbh-act" href="' + esc(m.acts[k].href) + '">' + esc(m.acts[k].label) + icon('arrow-right', 10) + '</a>';
        h += '</div>';
      }
      h += '</div>';
    }
    if (st.busy) h += '<div class="bbh-msg bbh-him bbh-wait" aria-label="Harvey is writing"><p><i></i><i></i><i></i></p></div>';
    if (!started && !st.busy) {
      h += '<div class="bbh-asks"><p class="bbh-pen">' + PEN + '<span>Or start with one of these</span></p>';
      for (i = 0; i < STARTERS.length; i++) h += '<button type="button" class="bbh-ask" data-ask="' + i + '"><span>' + esc(STARTERS[i]) + '</span>' + icon('arrow-right', 12) + '</button>';
      h += '</div>';
    }
    log.innerHTML = h;
    if (gate) { log.appendChild(gate); }
    root.querySelector('.bbh-new').hidden = !started;
    root.querySelector('.bbh-send').disabled = st.busy || !field.value.trim();
    // a new answer opens with the question that asked it at the top, so a long answer is read from its first line
    if (!started) log.scrollTop = 0;
    else if (st.busy) log.scrollTop = log.scrollHeight;
    else { var ms = log.querySelectorAll('.bbh-msg'), prev = ms[ms.length - 2], anchor = prev && prev.classList.contains('bbh-you') ? prev : ms[ms.length - 1]; log.scrollTop = anchor ? anchor.offsetTop - 18 : 0; }
  }
  function answer(m) { st.busy = false; st.msgs.push(m); draw(); save(); }
  // a first look the assistant put together: built from text only
  function report(d) {
    var r = d.report || {}, h = '<div class="bbh-report"><span class="bbh-cap">First look · ' + esc(d.ref || '') + '</span><b>' + esc(r.company ? 'Where ' + r.company + ' should start' : 'Where to start') + '</b>';
    if (r.summary) h += '<p>' + esc(r.summary) + '</p>';
    var starts = (r.start || []).map(function (n) { var a = (r.areas || []).filter(function (x) { return x.n === n; })[0]; return a ? a.name : null; }).filter(Boolean);
    if (starts.length) h += '<p>Start with: ' + esc(starts.join(', ')) + '.</p>';
    return h + '<small>An automated first look, based only on what you told me. A full Discovery is Ben’s own appraisal of the business.</small></div>';
  }
  function scrollTo(id) {
    var el = id && document.getElementById(id);
    if (!el) { window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); return; }
    el.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
  }
  // what the server asked for, a moment after the reply shows
  function run(actions) {
    (actions || []).forEach(function (a, i) {
      setTimeout(function () {
        if (a.type === 'go_to' && typeof a.path === 'string' && a.path.charAt(0) === '/') {
          var id = a.section ? (SECTIONS[a.section] || a.section) : '';
          if (a.path === (location.pathname.replace(/\/$/, '') || '/')) { if (phone()) close(); scrollTo(id); }
          else { st.open = true; save(); location.href = a.path + (id ? '#' + id : ''); }
        } else if (a.type === 'book_coffee') { if (phone()) close(); if (window.BBBooking) window.BBBooking.open(); }
        else if (a.type === 'open_request') { st.open = !phone(); save(); location.href = '/contact#request'; }
      }, 700 + i * 300);
    });
  }
  function navNote(actions) {
    (actions || []).forEach(function (a) {
      if (a.type !== 'go_to') return;
      var here = (location.pathname.replace(/\/$/, '') || '/') === a.path;
      st.msgs.push({ who: 'nav', text: here ? 'Moved down the page' : 'Going to ' + (PAGE_NAMES[a.path] || a.path) });
    });
  }
  function post(url, body) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.ok = r.ok && j.ok !== false; return j; }); });
  }
  function send(text) {
    text = String(text || '').replace(/\s+$/, '').slice(0, MAX);
    if (!text.trim() || st.busy || gate) return;
    st.msgs.push({ who: 'u', text: text }); st.busy = true; field.value = ''; grow(); draw(); save();
    if (window.BBTrack) window.BBTrack('toto_message');
    var messages = st.msgs.filter(function (m) { return m.who === 'u' || m.who === 'h'; }).map(function (m) { return { role: m.who === 'u' ? 'user' : 'assistant', text: m.text }; });
    post(CHAT.endpoint, { session: session(), page: location.pathname, messages: messages })
      .then(function (j) {
        if (!j.ok || !j.reply) { answer(j.error ? { who: 'h', text: String(j.error), acts: [START, COFFEE] } : FAILED); return; }
        navNote(j.actions);
        var m = { who: 'h', text: String(j.reply) };
        (j.actions || []).forEach(function (a) { if (a.type === 'report') m.report = { ref: a.ref, report: a.report }; });
        if (j.limited && !j.gate) m.acts = [START, COFFEE];
        answer(m);
        if (j.gate) showGate(); else run(j.actions);
      })
      .catch(function () { answer(FAILED); });
  }
  // the server asks for a name and an email before a long conversation goes on: a code sent to the email proves it
  function showGate() {
    if (gate) { draw(); return; }
    gate = document.createElement('form'); gate.className = 'bbh-gate'; gate.noValidate = true;
    gate.innerHTML = '<p>To keep talking, leave your name and email. I’ll send a six-digit code to check it’s you.</p>' +
      '<input type="text" name="name" placeholder="Your name" autocomplete="name" aria-label="Your name" maxlength="120">' +
      '<input type="email" name="email" placeholder="you@company.com" autocomplete="email" aria-label="Your email" maxlength="200">' +
      '<input type="text" name="code" placeholder="6-digit code from the email" inputmode="numeric" autocomplete="one-time-code" aria-label="Code from the email" maxlength="7" hidden>' +
      '<button type="submit" class="bbh-act bbh-go">Send me a code' + icon('arrow-right', 10) + '</button>' +
      '<small>Used so Ben can follow up. See the <a href="/privacy">privacy page</a>.</small><span class="bbh-gate-err" aria-live="polite"></span>';
    var step = 'details';
    gate.addEventListener('submit', function (e) {
      e.preventDefault(); e.stopPropagation();
      var btn = gate.querySelector('button'), err = gate.querySelector('.bbh-gate-err'), f = gate.elements;
      btn.disabled = true; err.textContent = '';
      if (step === 'details') {
        post('/api/visitor/code', { session: session(), name: f.name.value.trim(), email: f.email.value.trim() }).then(function (j) {
          btn.disabled = false;
          if (!j.ok) { err.textContent = j.error || 'That did not send. Please try again.'; return; }
          step = 'code'; f.name.hidden = f.email.hidden = true; f.code.hidden = false; btn.innerHTML = 'Check the code' + icon('arrow-right', 10);
          gate.querySelector('p').textContent = 'A code is on its way to ' + f.email.value.trim() + '. Type it here.'; f.code.focus();
        }).catch(function () { btn.disabled = false; err.textContent = 'That did not send. Please try again.'; });
      } else {
        post('/api/visitor', { session: session(), code: f.code.value.trim() }).then(function (j) {
          btn.disabled = false;
          if (!j.ok) { err.textContent = j.error || 'That code is not right.'; return; }
          gate = null;
          // ask the last question again, now that the conversation can go on
          var last = null; for (var i = st.msgs.length - 1; i >= 0; i--) if (st.msgs[i].who === 'u') { last = st.msgs[i]; st.msgs.length = i; break; }
          draw(); save(); if (last) send(last.text);
        }).catch(function () { btn.disabled = false; err.textContent = 'That did not go through. Please try again.'; });
      }
    });
    draw();
    gate.scrollIntoView({ block: 'nearest' });
  }
  function onClick(e) {
    var t = e.target.closest('[data-act], [data-ask], a.bbh-act'); if (!t) return;
    if (t.hasAttribute('data-ask')) { send(STARTERS[+t.getAttribute('data-ask')]); return; }
    var act = t.getAttribute('data-act');
    if (act === 'close') close();
    else if (act === 'new') { st.msgs = [HELLO]; st.busy = false; gate = null; field.value = ''; grow(); draw(); save(); field.focus({ preventScroll: true }); }
    else if (act === 'book') { if (phone()) close(); /* the coffee window opens from this same click: see booking.js */ }
    else if (t.tagName === 'A' && phone()) { st.open = false; save(); }
  }
  // on a phone the on-screen keyboard covers the bottom of the window: keep the box and the last message above it
  function fit() {
    if (!root || !st.open) return;
    var vv = window.visualViewport;
    if (phone() && vv) { root.style.height = vv.height + 'px'; root.style.top = vv.offsetTop + 'px'; } else { root.style.height = ''; root.style.top = ''; }
  }
  function open(from, question) {
    if (!root) build();
    if (!st.msgs.length) st.msgs = [HELLO];
    theme();
    if (!st.open) { lastFocus = from || document.activeElement; st.open = true; root.classList.add('is-open'); document.documentElement.classList.add('bbh-on'); if (phone()) document.documentElement.style.overflow = 'hidden'; }
    fit(); draw(); save();
    if (question) send(question);
    if (window.BBTrack && !question) window.BBTrack('toto_open');
    if (!phone() || !question) { try { field.focus({ preventScroll: true }); } catch (e) {} }
  }
  function close() {
    if (!root || !st.open) return;
    st.open = false; root.classList.remove('is-open'); document.documentElement.classList.remove('bbh-on'); document.documentElement.style.overflow = ''; save();
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) { try { lastFocus.focus({ preventScroll: true }); } catch (e) {} }
  }

  // the chat button, every "Ask Harvey" link, and the home page's "What I build" tiles
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var t = e.target.closest ? e.target.closest('button[aria-label="Ask Harvey"], a[href="#ask"], [data-bb-chat]') : null;
    if (!t || (root && root.contains(t))) return;
    e.preventDefault();
    if (t.getAttribute('aria-label') === 'Ask Harvey' && st.open) { close(); return; }      // the corner button opens and closes
    open(t);
  });
  window.addEventListener('resize', fit);
  if (window.visualViewport) { window.visualViewport.addEventListener('resize', fit); window.visualViewport.addEventListener('scroll', fit); }
  // the page's light and dark switch, while the window is open
  document.addEventListener('click', function () { if (st.open) setTimeout(theme, 60); }, true);

  window.BBChat = { open: function (q) { open(null, q); }, close: close };
  // a conversation left open on the last page opens again on this one (desktop only: on a phone it would cover the page)
  function resume() { if (load() && !phone()) open(null); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', resume); else resume();
})();
