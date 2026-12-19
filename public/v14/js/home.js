/* v14 home page: the parts that move. Plain script; the page reads in full without it (every number below is already
   in the HTML at its starting value). Logic and timings from the design export's DesktopA/Main logic blocks.
   1. The sum: three sliders drive the result card, in the visitor's currency. The sliders move by themselves once, the
      first time they are on screen, to show that they are live; taking hold of one stops that for good.
   2. Your people: the AI share of the bar counts up from 0 to 80% the first time it is properly on screen.
   3. The scorecard lives in v14/js/scorecard.js (shared with /method).
   4. The work: one panel open at a time (hover or focus on a desktop, tap on a phone).
   5. What I build: each item asks Harvey about itself.
   With reduced motion nothing moves by itself: the bar shows 80 / 20 and the sliders stay where they are. */
(function () {
  'use strict';
  var calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var wide = window.matchMedia ? window.matchMedia('(min-width: 1024px)') : { matches: true, addEventListener: function () {} };
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ---------- 1. the sum ---------- */
  (function () {
    var inputs = { turnover: $('#c-turnover'), margin: $('#c-margin'), multiple: $('#c-multiple') };
    if (!inputs.turnover) return;
    function put(key, text) { $$('[data-o="' + key + '"] > span').forEach(function (el) { el.textContent = text; }); }
    // money without its sign: the sign is in the page twice (£ and $) and the CSS shows the visitor's
    function short(n) { return n >= 1e6 ? parseFloat((n / 1e6).toFixed(n >= 1e8 ? 0 : 2)) + 'm' : Math.round(n / 1000) + 'k'; }
    function money(n) { return Math.round(n).toLocaleString('en-US'); }
    function update() {
      var t = Number(inputs.turnover.value) || 10, m = Number(inputs.margin.value) || 10, x = Number(inputs.multiple.value) || 6;
      var turnover = t * 1e6, ebitda = turnover * m / 100, added = turnover * 0.01, up = added / ebitda * 100, costs = turnover - ebitda;
      put('turnover', t + 'm');
      put('margin', m + '%');
      put('multiple', (x % 1 ? x.toFixed(1) : x) + '×');
      put('ebitda', short(ebitda));
      put('valuation', short(ebitda * x));
      put('added', money(added));
      put('up', '+' + Math.round(up * 10) / 10 + '%');
      put('newEbitda', short(ebitda + added));
      put('newValuation', short((ebitda + added) * x));
      put('value', money(added * x));
      put('pricesUp', money(added));
      put('costsDown', money(costs * 0.01));
      put('costShare', (100 - m) + '%');
      for (var k in inputs) inputs[k].setAttribute('aria-valuetext', $('[data-o="' + k + '"]').textContent.trim());
    }
    var done = false, frame = 0, timer = 0, seen = null, moving = null, home = 0;
    function stop(taken) {
      clearTimeout(timer); cancelAnimationFrame(frame); if (seen) seen.disconnect();
      if (!done && moving && moving !== taken) { inputs[moving].value = home; update(); }
      done = true; moving = null;
    }
    Object.keys(inputs).forEach(function (k) {
      inputs[k].addEventListener('input', function () { stop(k); update(); });
      ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) { inputs[k].addEventListener(ev, function () { stop(k); }, { passive: true }); });
    });
    update();
    if (calm || !window.IntersectionObserver) return;
    // revenue out and back, then margin, then the multiple: [slider, how far it goes, its step, ms]
    var moves = [['turnover', 30, 1, 1000], ['margin', 18, 1, 850], ['multiple', 9, 0.5, 850]];
    function play() {
      var i = 0, t0 = 0;
      function tick(now) {
        if (done) return;
        if (!t0) { t0 = now; moving = moves[i][0]; home = Number(inputs[moving].value); }
        var mv = moves[i], p = Math.min(1, (now - t0) / mv[3]), out = (1 - Math.cos(p * 2 * Math.PI)) / 2;
        var v = Math.round((home + (mv[1] - home) * out) / mv[2]) * mv[2];
        if (Number(inputs[mv[0]].value) !== v) { inputs[mv[0]].value = v; update(); }
        if (p >= 1) { inputs[mv[0]].value = home; update(); i++; t0 = 0; moving = null; if (i >= moves.length) { done = true; return; } }
        frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    }
    seen = new IntersectionObserver(function (es) {
      if (!es.some(function (e) { return e.isIntersecting; })) return;
      seen.disconnect(); timer = setTimeout(play, 400);
    }, { rootMargin: '0px 0px -35% 0px', threshold: 1 });   // the last slider is well up the screen, so the results show too
    seen.observe(inputs.multiple);
  })();

  /* ---------- 2. the split bar ---------- */
  (function () {
    var bar = $('#split'); if (!bar) return;
    var ai = $('[data-ai]'), you = $('[data-you]');
    function set(v) { bar.style.setProperty('--ai', v); ai.textContent = Math.round(v); you.textContent = 100 - Math.round(v); }
    if (calm || !window.IntersectionObserver) return;
    var rect = bar.getBoundingClientRect();
    if (rect.top < window.innerHeight * .82 && rect.bottom > 0) return;   // already on screen when the page opened: leave it at 80
    set(0);
    var io = new IntersectionObserver(function (es) {
      if (!es.some(function (e) { return e.isIntersecting; })) return;
      io.disconnect();
      setTimeout(function () {
        var t0 = 0, ms = 1500;
        function tick(now) {
          if (!t0) t0 = now;
          var p = Math.min(1, (now - t0) / ms), e = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;   // slow start, slow finish
          set(Math.round(800 * e) / 10);
          if (p < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      }, 200);
    }, { rootMargin: '0px 0px -18% 0px', threshold: 1 });
    io.observe(bar);
  })();

  /* ---------- 4. the work ---------- */
  (function () {
    var box = $('[data-panels]'); if (!box) return;
    var panels = $$('.wp', box);
    function open(p) {
      panels.forEach(function (q) {
        var on = q === p;
        q.classList.toggle('is-on', on);
        $('.wp-tab', q).setAttribute('aria-expanded', on ? 'true' : 'false');
      });
    }
    panels.forEach(function (p) {
      var tab = $('.wp-tab', p);
      tab.addEventListener('click', function () { if (!p.classList.contains('is-on')) open(p); });
      p.addEventListener('mouseenter', function () { if (wide.matches && !p.classList.contains('is-on')) open(p); });
      p.addEventListener('focusin', function () { if (wide.matches && !p.classList.contains('is-on')) open(p); });
    });
  })();

  /* ---------- 5. what I build: ask Harvey ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ask]'); if (!b || b.closest('.bbh')) return;
    e.preventDefault();
    if (window.BBChat) window.BBChat.open(b.getAttribute('data-ask'));
  });
})();
