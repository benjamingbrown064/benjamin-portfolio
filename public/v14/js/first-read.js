/* The first read (/first-read). Every word is in the page; this shows one screen at a time and fills in numbers.
   Screens, in the card under the banner: fork (A something new, B a running business) → ten questions (one per area) →
   last step (own words, typed or dictated) → the read. A to E pick an answer. The card's top line counts the steps and
   marks the stage (.fr-route) and the ten areas (.fr-bars). "Email me this" posts the picks to /api/discovery, which
   works the read out again on the server. Progress is kept in sessionStorage so a reload carries on. */
(function () {
  'use strict';
  var root = document.querySelector('.fr');
  if (!root) return;
  function $(s, el) { return (el || root).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || root).querySelectorAll(s)); }
  var KEY = 'bb:first-read', W = { s: 1, p: 2, o: 3 };
  var S = load() || fresh();
  function fresh() { return { screen: 'fork', j: null, i: 0, picks: [null, null, null, null, null, null, null, null, null, null], note: '' }; }
  function load() {
    try {
      var s = JSON.parse(sessionStorage.getItem(KEY));
      if (s && s.screen === 'intro') s.screen = 'fork';   // the earlier page opened on an intro screen; the banner does that now
      return s && s.picks && s.picks.length === 10 ? s : null;
    } catch (e) { return null; }
  }
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function reduced() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }

  var note = $('#fr-note');
  var prog = $$('.fr-bars i'), stages = $$('.fr-route span');

  /* ---------- drawing ---------- */
  function screenEl() {
    if (S.screen === 'q') return $('.fr-q[data-j="' + S.j + '"][data-i="' + S.i + '"]');
    return $('.fr-scr[data-s="' + S.screen + '"]');
  }
  // s solid, p partly, o open; n a skipped area: not answered, left out of the read (never counted as open)
  function grade(n) { var k = S.picks[n]; if (k === null) return 'n'; var b = $('.fr-q[data-j="' + S.j + '"][data-i="' + n + '"] .fr-opt[data-k="' + k + '"]'); return b ? b.getAttribute('data-g') : 'o'; }
  function draw(focus) {
    var cur = screenEl();
    if (!cur) { S = fresh(); cur = screenEl(); }
    $$('.fr-scr').forEach(function (el) { el.hidden = el !== cur; });
    root.setAttribute('data-screen', S.screen);
    root.setAttribute('data-j', S.j || '');
    $$('[data-j-only]').forEach(function (el) { el.hidden = el.getAttribute('data-j-only') !== S.j; });
    // the card's top line: the counter
    $$('.fr-count [data-c]').forEach(function (el) { el.hidden = el.getAttribute('data-c') !== S.screen; });
    $('[data-fr-num]').textContent = String(S.i + 1);
    // the ten bars: done areas ink (was), the current one red (on)
    var step = S.screen === 'q' ? S.i : S.screen === 'last' || S.screen === 'done' ? 10 : -1;
    prog.forEach(function (el, n) { el.className = n < step ? 'was' : n === step ? 'on' : ''; });
    // the route: stages 0-3 hold areas, 4 is where to start
    var ranges = [[0, 1], [2, 4], [5, 8], [9, 9], [10, 10]];
    stages.forEach(function (el, k) {
      var r = ranges[k];
      el.className = step >= r[0] && step <= r[1] ? 'on' : step > r[1] ? 'was' : '';
    });
    // answers picked so far
    if (S.screen === 'q') $$('.fr-opt', cur).forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-k') === S.picks[S.i])); });
    if (S.screen === 'fork') $$('.fr-opt', cur).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-j') === S.j)); });
    if (S.screen === 'last' && note.value !== S.note) note.value = S.note;
    if (S.screen === 'done') result(cur);
    if (S.screen !== 'last') stopTalk();
    save();
    if (focus) {
      if (!reduced()) { cur.classList.remove('fr-enter'); void cur.offsetWidth; cur.classList.add('fr-enter'); }
      var h = S.screen === 'last' ? note : $('.fr-h', cur);
      if (h) h.focus({ preventScroll: true });
      // keep the card's top in view (it sits under the banner): bring it up when it has moved off the top or too far down
      var top = root.getBoundingClientRect().top;
      if (top < 60 || top > innerHeight * 0.5) window.scrollTo({ top: Math.max(0, scrollY + top - 90), behavior: reduced() ? 'auto' : 'smooth' });
    }
  }

  function result(el) {
    var open = 0, partly = 0, skipped = 0;
    $$('.fr-res .r', el).forEach(function (li, n) {
      var g = grade(n);
      li.setAttribute('data-g', g);
      if (g === 'o') open++; else if (g === 'p') partly++; else if (g === 'n') skipped++;
    });
    var which = skipped === 10 ? 'none' : open === 1 ? 'one' : open > 1 ? 'many' : partly ? 'partly' : 'solid';
    $$('[data-lead]', el).forEach(function (s) { s.hidden = s.getAttribute('data-lead') !== which; });
    $('[data-fr-open]', el).textContent = String(open);
    $('.fr-skipped', el).hidden = !skipped || skipped === 10;
    // the bars fill once the read shows (at once under reduced motion: the CSS shows them full)
    var res = $('.fr-res', el);
    res.classList.remove('in');
    requestAnimationFrame(function () { requestAnimationFrame(function () { res.classList.add('in'); }); });
    var said = S.note.trim();
    $('.fr-said', el).hidden = !said;
    $('[data-fr-said]', el).textContent = said;
  }

  /* ---------- moving ---------- */
  function go(next) { for (var k in next) S[k] = next[k]; draw(true); }
  function pick(k) {
    S.picks[S.i] = k;
    if (S.i < 9) go({ i: S.i + 1 }); else go({ screen: 'last' });
  }
  function back() {
    if (S.screen === 'q' && S.i > 0) go({ i: S.i - 1 });
    else if (S.screen === 'q') go({ screen: 'fork' });
    else if (S.screen === 'last') { S.note = note.value; go({ screen: 'q', i: 9 }); }
  }
  function choose(j) {
    // a new journey starts its answers afresh; the same one keeps them
    if (j !== S.j) { S.picks = fresh().picks; S.note = ''; }
    go({ j: j, screen: 'q', i: 0 });
  }

  root.addEventListener('click', function (e) {
    var t = e.target.closest('button, a');
    if (!t || !root.contains(t)) return;
    if (t.hasAttribute('data-fr-back')) back();
    else if (t.hasAttribute('data-fr-skip')) { S.picks[S.i] = null; if (S.i < 9) go({ i: S.i + 1 }); else go({ screen: 'last' }); }
    else if (t.hasAttribute('data-fr-finish')) { S.note = note.value; go({ screen: 'done' }); }
    else if (t.hasAttribute('data-fr-restart')) { stopTalk(); S = fresh(); resetMail(); go({}); }
    else if (t.classList.contains('fr-opt') && t.hasAttribute('data-j')) choose(t.getAttribute('data-j'));
    else if (t.classList.contains('fr-opt')) pick(+t.getAttribute('data-k'));
  });

  // A to E pick an answer (A or B on the fork), as the hint says. Not while typing, and not with a modifier key.
  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    var t = e.target;
    if (t && /^(TEXTAREA|INPUT|SELECT)$/.test(t.tagName)) return;
    if (t && t !== document.body && !root.contains(t)) return;   // focus is in another window (cookie bar, chat, booking)
    if (document.documentElement.classList.contains('bbh-on')) return;
    var box = root.getBoundingClientRect();
    if (box.bottom < 80 || box.top > innerHeight - 80) return;   // the card is off screen: the keys are the page's own
    var n = 'ABCDE'.indexOf((e.key || '').toUpperCase());
    if (n < 0 || e.key.length !== 1) return;
    var cur = screenEl(), b = cur && $$('.fr-opt', cur)[n];
    if (!b || (S.screen !== 'q' && S.screen !== 'fork')) return;
    e.preventDefault();
    b.click();
  });
  note.addEventListener('input', function () { S.note = note.value; save(); });
  note.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); S.note = note.value; go({ screen: 'done' }); }
  });

  /* ---------- talk instead: the browser's own dictation into the last step ---------- */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, talk = $('.fr-talk'), voiceMsg = $('.fr-voice'), rec = null;
  function msg(m) { voiceMsg.setAttribute('data-m', m || ''); $$('[data-m]', voiceMsg).forEach(function (s) { s.hidden = s.getAttribute('data-m') !== m; }); }
  msg('');
  if (SR) {
    talk.hidden = false;
    $$('.fr-if-voice').forEach(function (el) { el.hidden = false; });
    note.placeholder = note.getAttribute('data-ph-voice');
  }
  function stopTalk() { if (rec) { try { rec.abort(); } catch (e) {} rec = null; } talk.setAttribute('aria-pressed', 'false'); }
  talk.addEventListener('click', function () {
    if (rec) { try { rec.stop(); } catch (e) {} return; }
    var r = new SR(), base = note.value.replace(/\s+$/, '');
    r.lang = navigator.language || 'en-GB';
    r.interimResults = true; r.continuous = true;
    r.onresult = function (ev) {
      var said = '';
      for (var k = 0; k < ev.results.length; k++) said += ev.results[k][0].transcript;
      note.value = (base ? base + ' ' : '') + said.trim();
      S.note = note.value; save();
    };
    r.onerror = function (ev) {
      var er = ev && ev.error;
      msg(er === 'not-allowed' || er === 'service-not-allowed' ? 'denied' : er === 'no-speech' ? 'silent' : er === 'aborted' ? '' : 'failed');
    };
    r.onend = function () { if (rec === r) rec = null; talk.setAttribute('aria-pressed', 'false'); };
    rec = r; msg('');
    talk.setAttribute('aria-pressed', 'true');
    try { r.start(); } catch (err) { rec = null; talk.setAttribute('aria-pressed', 'false'); msg('start'); }
  });

  /* ---------- email me this ---------- */
  var open = $('.fr-mail-open'), form = $('#fr-mail'), field = $('#fr-mail-to'), sendBtn = $('.fr-mail-go'), errText = $('[data-err]', form), errPlain = errText.textContent;
  function mstate(s) { form.setAttribute('data-state', s); }
  function resetMail() { form.hidden = true; open.setAttribute('aria-expanded', 'false'); mstate('idle'); sendBtn.disabled = false; }
  open.addEventListener('click', function () { form.hidden = false; open.setAttribute('aria-expanded', 'true'); field.focus(); });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var email = field.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { mstate('bad'); field.focus(); return; }
    var body = { form: 'first-read', email: email, journey: S.j, picks: S.picks, note: S.note.trim() || null, page: location.pathname };
    mstate('busy'); sendBtn.disabled = true;
    fetch('/api/discovery', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) {
        sendBtn.disabled = false;
        if (x.ok && !x.j.error) { mstate('ok'); return; }
        errText.textContent = x.j.error ? String(x.j.error) : errPlain;   // the server's own words when it gives them
        mstate('err');
      })
      .catch(function () { sendBtn.disabled = false; errText.textContent = errPlain; mstate('err'); });
  });

  draw(false);
  // a reload part-way through carries on where it was: bring the card into view rather than the banner
  if (S.screen !== 'fork' && !location.hash) root.scrollIntoView({ block: 'start' });
})();
