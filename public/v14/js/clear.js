/* v14 · the clear version: what every converted page does (pages with look="clear", see clear.css). Plain script.
   From the design export of 29 Dec 2026 (its assets/js/site.js and the script inside index.html). The theme, pounds or
   dollars, the clocks and the Harvey button stay with site.js.
   1. Pen marks: each stroke of an svg.mark gets a share of the time by its length, drawn one after another, after the
      words beside it are written.
   2. The banner's opening (.bn.pre): once the display font is in (or after 1.2s) the photograph settles, the headline
      fills, the stop lands, and then the pen note is written.
   3. Things rise into view once (.rise gets .in), which also draws any pen marks inside them.
   4. Figures marked data-count count up once, the first time they are on screen. Where a figure is in the page twice
      (.gbp and .usd), both count, so switching currency part way shows the right one.
   Pages call window.BBClear.marks(el) and .watch(el) for anything they add later.
   With reduced motion nothing moves: the classes are set at once and the CSS shows everything finished. */
(function () {
  'use strict';
  var calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ---------- 1. pen marks ---------- */
  function marks(scope) {
    all('svg.mark', scope).forEach(function (svg) {
      var ps = all('path', svg), lens = ps.map(function (p) { try { return p.getTotalLength(); } catch (e) { return 1; } });
      var total = lens.reduce(function (a, b) { return a + b; }, 0) || 1;
      var words = svg.closest('.write') || (svg.parentElement && svg.parentElement.querySelector('.write'));
      var t = words ? 1.15 : 0.45;
      ps.forEach(function (p, i) {
        var d = Math.max(0.12, 0.9 * lens[i] / total);
        p.style.transitionDuration = d + 's'; p.style.transitionDelay = t + 's';
        p.style.transitionTimingFunction = i ? 'cubic-bezier(.2,.6,.3,1)' : 'cubic-bezier(.55,0,.35,1)';
        t += d + 0.04;
      });
    });
  }
  marks(document);

  /* ---------- 2. the banner ---------- */
  all('.bn').forEach(function (bn) {
    var nb = bn.querySelector('.bn-nb');
    function go() {
      bn.classList.remove('pre');
      if (nb) setTimeout(function () { nb.classList.add('in'); }, calm ? 0 : 2250);
    }
    if (calm || !bn.classList.contains('pre')) { go(); return; }
    var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    Promise.race([ready, new Promise(function (r) { setTimeout(r, 1200); })]).then(function () { requestAnimationFrame(go); });
  });

  /* ---------- 3. rise into view ---------- */
  // A pen note that rises (.pen.write.rise) is clipped to nothing until it is written, and the observer counts that
  // clip, so its parent is watched instead.
  var io = window.IntersectionObserver ? new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      if (e.target.classList.contains('rise')) e.target.classList.add('in');
      (e.target._bbRise || []).forEach(function (el) { el.classList.add('in'); });
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -4% 0px' }) : null;
  function watch(scope) {
    all('.rise', scope).forEach(function (el) {
      if (!io || calm) { el.classList.add('in'); return; }
      if (!el.classList.contains('write') || !el.parentElement) { io.observe(el); return; }
      var host = el.parentElement;
      (host._bbRise = host._bbRise || []).push(el);
      io.observe(host);
    });
  }
  watch(document);

  /* ---------- 4. figures count up ---------- */
  function count(el) {
    var parts = all('.gbp,.usd', el);
    (parts.length ? parts : [el]).forEach(function (node) {
      var final = node.textContent, m = final.match(/^(\D*)([\d.,]+)(.*)$/);
      if (!m) return;
      var raw = m[2].replace(/,/g, ''), to = Number(raw), dec = (raw.split('.')[1] || '').length, comma = m[2].indexOf(',') > -1, t0 = 0;
      if (!isFinite(to)) return;
      function fmt(v) { var s = v.toFixed(dec); return comma ? Number(s).toLocaleString('en-GB', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : s; }
      function tick(now) {
        if (!t0) t0 = now;
        var p = Math.min(1, (now - t0) / 1000), v = to * (1 - Math.pow(1 - p, 3));
        node.textContent = p < 1 ? m[1] + fmt(v) + m[3] : final;
        if (p < 1) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }
  if (!calm && window.IntersectionObserver) {
    var cu = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { cu.unobserve(e.target); count(e.target); } });
    }, { threshold: 0.6 });
    all('[data-count]').forEach(function (el) { cu.observe(el); });
  }

  window.BBClear = { calm: calm, marks: marks, watch: watch };
})();
