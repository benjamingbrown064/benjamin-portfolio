/* v14 · the about page.
   - The time difference between York and Costa Mesa. The HTML says 8 hours "most of the year"; here we work out today's
     figure from the two time zones (7 for a few weeks in spring and autumn, when the clocks change on different dates)
     and show "right now" instead. Only the number and which phrase shows change; the words are in the HTML.
   - The plane flies on a stage drawn at the map's design size; it is scaled here to the map's width.
   - The flight map holds its loop at the start until it is on screen, so the visitor sees the plane take off.
   The local times on the map are [data-tz] clocks, kept current by site.js. */
(function () {
  'use strict';

  /* ---------- time difference ---------- */
  function minutes(tz, d) {
    var p = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
      .formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) / 60000;
  }
  function tzd() {
    var box = document.querySelector('[data-tzd]');
    if (!box) return;
    try {
      var now = new Date();
      var h = (minutes('Europe/London', now) - minutes('America/Los_Angeles', now)) / 60;
      if (!isFinite(h) || h < 1 || h > 12) return;
      box.querySelector('[data-tzd-n]').textContent = String(h);
      box.classList.add('live');
    } catch (e) { /* keep "8 hours, most of the year" */ }
  }
  tzd();
  setInterval(tzd, 600000);

  /* ---------- the plane's stage, scaled to the map's width ---------- */
  var maps = [].slice.call(document.querySelectorAll('.fl'));
  function fit(fl) {
    var w = fl.clientWidth, base = fl.classList.contains('fl-d') ? 1280 : 390;
    if (w) { fl.style.setProperty('--k', String(w / base)); fl.setAttribute('data-k', ''); }
  }
  maps.forEach(fit);
  if ('ResizeObserver' in window) {
    var ro = new ResizeObserver(function (es) { es.forEach(function (e) { fit(e.target); }); });
    maps.forEach(function (fl) { ro.observe(fl); });
  } else {
    window.addEventListener('resize', function () { maps.forEach(fit); });
  }

  /* ---------- the flight starts when the map is on screen ---------- */
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) return;
  maps.forEach(function (fl) {
    fl.classList.add('fl-wait');
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        fl.classList.remove('fl-wait');
        io.disconnect();
      });
    }, { threshold: 0.4 });
    io.observe(fl);
  });
})();
