/* v14 home page, clear version: the parts that move. Plain script; the page reads in full without it (every word and
   every number below is already in the HTML, at its starting value). From the design export of 29 Dec 2026 (the script
   inside its index.html). clear.js does the banner, the pen marks, things rising into view and the counting figures.
   1. The work and the notes block: one panel open at a time (hover or focus on a desktop, tap on a phone).
   2. Where is it weak: choosing an area (hover, focus or click) shows its card; on a phone the card sits under its row.
      The bars fill the first time the list is on screen, then "Start here" is written on the open card.
   3. Three steps: the first time they are on screen, step 1 scans and rings a square, step 2 inks its row and column,
      step 3 stamps it handed over.
   4. What is 1% worth: two sliders drive the squares and the result. Money shows in the visitor's currency (both signs
      are in the page and the CSS shows one, see site.js); the £/$ switch changes every figure on the page at once.
   With reduced motion nothing moves by itself: every part shows finished. */
(function () {
  'use strict';
  var calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function mq(q) { return window.matchMedia ? window.matchMedia(q) : { matches: true, addEventListener: function () {} }; }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, calm ? 0 : ms); }); }
  function once(el, threshold, fn) {
    if (!el) return;
    if (!window.IntersectionObserver) { fn(); return; }
    var io = new IntersectionObserver(function (es) {
      if (!es.some(function (e) { return e.isIntersecting; })) return;
      io.disconnect(); fn();
    }, { threshold: threshold });
    io.observe(el);
  }

  /* ---------- 1. the work, and the notes block in the same form ---------- */
  $$('[data-panels]').forEach(function (box) {
    var panels = $$('.wp', box), hover = mq('(hover: hover) and (min-width: 821px)'), wide = mq('(min-width: 821px)');
    function open(p) {
      panels.forEach(function (q) {
        var on = q === p;
        q.classList.toggle('is-on', on);
        $('.wp-tab', q).setAttribute('aria-expanded', on ? 'true' : 'false');
      });
    }
    panels.forEach(function (p) {
      $('.wp-tab', p).addEventListener('click', function () { if (!p.classList.contains('is-on')) open(p); });
      p.addEventListener('mouseenter', function () { if (hover.matches && !p.classList.contains('is-on')) open(p); });
      p.addEventListener('focusin', function () { if (wide.matches && !p.classList.contains('is-on')) open(p); });
    });
  });

  /* ---------- 2. where is it weak ---------- */
  (function () {
    var sc = $('[data-sc2]'); if (!sc) return;
    var rows = $$('.row', sc), hover = mq('(hover: hover) and (min-width: 861px)'), cur = -1, went = false;
    function draw(det) { det.classList.add('in'); }
    function pick(i, first) {
      if (i === cur) return;
      cur = i;
      rows.forEach(function (r, k) {
        var on = k === i, det = document.getElementById(r.getAttribute('aria-controls'));
        r.classList.toggle('on', on);
        r.setAttribute('aria-expanded', on ? 'true' : 'false');
        if (!det) return;
        if (!on) { det.hidden = true; return; }
        det.hidden = false;
        if (first || calm) return;
        det.classList.add('enter');
        void det.offsetWidth;
        det.classList.remove('enter');
        if (went) setTimeout(function () { draw(det); }, 380);
      });
    }
    var start = rows.findIndex(function (r) { return r.getAttribute('aria-expanded') === 'true'; });
    pick(start < 0 ? 0 : start, true);
    rows.forEach(function (r, k) {
      r.addEventListener('click', function () { pick(k); });
      r.addEventListener('mouseenter', function () { if (hover.matches) pick(k); });
    });
    once(sc, 0.25, function () {
      went = true; sc.classList.add('go');
      setTimeout(function () { var d = document.getElementById(rows[cur].getAttribute('aria-controls')); if (d) draw(d); }, calm ? 0 : 1500);
    });
  })();

  /* ---------- 3. three steps ---------- */
  (function () {
    var list = $('[data-steps]'); if (!list) return;
    var steps = $$('.stp', list);
    if (calm || !window.IntersectionObserver) return;   // the HTML already shows all three finished
    var HIT = 67, ROW = 6, COL = 7;
    function cross(i) { return i !== HIT && (Math.floor(i / 10) === ROW || i % 10 === COL); }
    // back to the start: no bar, no ring, no ink, no stamp (only once the section is still below the screen)
    var r = list.getBoundingClientRect();
    if (r.top < window.innerHeight) return;
    steps.forEach(function (li, k) {
      li.classList.remove('on');
      var cells = $$('.g10 > span', li);
      if (k === 0) { cells[HIT].classList.remove('hit'); var ring = $('.ring', cells[HIT]); if (ring) ring.classList.remove('in'); }
      if (k === 1) cells.forEach(function (c, i) { if (cross(i)) c.classList.remove('ink'); });
    });
    var play = [
      function (li) {
        li.classList.add('on', 'play');
        return wait(1150).then(function () {
          var c = $$('.g10 > span', li)[HIT]; c.classList.add('hit');
          return wait(40).then(function () { var ring = $('.ring', c); if (ring) ring.classList.add('in'); });
        });
      },
      function (li) {
        li.classList.add('on', 'play');
        $$('.g10 > span', li).forEach(function (c, i) {
          if (cross(i)) setTimeout(function () { c.classList.add('ink'); }, 250 + (Math.abs(Math.floor(i / 10) - ROW) + Math.abs(i % 10 - COL)) * 85);
        });
      },
      function (li) { li.classList.add('on', 'play'); }
    ];
    once(list, 0.35, function () { steps.forEach(function (li, k) { setTimeout(function () { play[k](li); }, k * 1600); }); });
  })();

  /* ---------- 4. what is 1% worth ---------- */
  (function () {
    var rev = $('#w-rev'), mar = $('#w-mar'); if (!rev || !mar) return;
    var grid = $('#w-grid'), cells = $$('span', grid), ring = $('.ring', grid), nudge = $('#w-try');
    function money(n) { return Math.round(n).toLocaleString('en-GB'); }
    function put(id, text) { var el = document.getElementById(id); if (!el) return; var s = $('span', el); (s || el).textContent = text; }
    function sym() { return document.documentElement.getAttribute('data-cur') === 'gbp' ? '£' : '$'; }
    function sum() {
      var t = Number(rev.value) || 10, m = Number(mar.value) || 10;
      var T = t * 1e6, E = T * m / 100, add = T * 0.01, up = Math.round(add / E * 1000) / 10;
      put('w-revv', t + 'm'); put('w-marv', m + '%');
      put('w-add', money(add)); put('w-up', '+' + up + '%'); put('w-val', money(add * 5));
      cells.forEach(function (c, i) { c.classList.toggle('p', i >= 100 - m); c.classList.toggle('one', i === 99 - m); });
      if (ring && ring.parentNode !== cells[99 - m]) cells[99 - m].appendChild(ring);
      put('w-say', 'At a ' + m + '% margin, one more square is ' + up + '% more profit.');
      rev.setAttribute('aria-valuetext', sym() + t + ' million');
      mar.setAttribute('aria-valuetext', m + '%');
      place(t);
    }
    // the nudge points at the revenue slider's thumb; its words sit to the right of the arrow, or to the left near the end
    function place(t) {
      if (!nudge) return;
      var rw = rev.clientWidth || 600, tx = (t - 1) / 99 * (rw - 24) + 12, note = $('.pen', nudge), tw = note.offsetWidth, L = 50;
      nudge.style.setProperty('--x', tx.toFixed(1) + 'px');
      if (tx + L + tw > rw) { L = -50 - tw; if (tx + L < 0) L = Math.max(-tx, rw - tx - tw); }
      note.style.left = L + 'px';
      nudge.classList.toggle('flip', L + tw / 2 < 0);
    }
    rev.addEventListener('input', sum); mar.addEventListener('input', sum);
    // the nudge has done its job the moment someone moves either slider: it fades at once, and the room it took closes
    // when they let go, so the slider never moves out from under a finger. Only a person's own input counts.
    var nudged = false;
    function hush(e) {
      if (nudged || !e.isTrusted || !nudge) return;
      nudged = true; nudge.classList.add('gone');
      e.target.addEventListener('change', function () { setTimeout(function () { nudge.parentElement.classList.add('shut'); }, 200); }, { once: true });
    }
    rev.addEventListener('input', hush); mar.addEventListener('input', hush);
    document.addEventListener('bb:cur', sum);
    if (window.ResizeObserver) new ResizeObserver(function () { place(Number(rev.value) || 10); }).observe(rev);
    sum();
  })();
})();
