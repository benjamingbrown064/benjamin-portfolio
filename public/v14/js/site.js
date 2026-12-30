/* v14 site: what every page needs. Plain script, no libraries.
   - Light and dark theme: the header button switches it; the choice is kept (bb:theme) and the inline script at the top
     of every page puts it back before anything paints, so it holds from page to page.
   - Pounds and dollars: every price is in the page twice (.gbp and .usd) and <html data-cur> says which shows. The
     inline script picks it before paint: the visitor's own choice (bb:cur), else pounds for UK visitors (bb_cc cookie set by
     src/proxy.ts), else dollars. Any [data-cur-set] button changes it, everywhere on the page, and the choice is kept.
     Scripts that draw prices themselves listen for the "bb:cur" event.
   - The clocks in the footer ([data-tz]).
   - Analytics consent bar and analytics events (as v13/site.js did on the earlier design): Google Analytics runs without
     cookies until the visitor accepts; the choice is kept (bb:consent) and can be reopened from any [data-cookie-settings]. */
(function () {
  'use strict';
  var html = document.documentElement;
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  /* ---------- theme ---------- */
  function paintTheme() {
    var dark = html.getAttribute('data-theme') === 'dark', label = dark ? 'Switch to light mode' : 'Switch to dark mode';
    [].forEach.call(document.querySelectorAll('[data-theme-toggle]'), function (b) { b.setAttribute('aria-label', label); b.title = label; b.setAttribute('aria-pressed', dark ? 'true' : 'false'); });
    var meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = '#000000';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-theme-toggle]'); if (!b) return;
    var next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', next); put('bb:theme', next); paintTheme();
    document.dispatchEvent(new CustomEvent('bb:theme', { detail: next }));
  });
  paintTheme();

  /* ---------- currency ---------- */
  function cur() { return html.getAttribute('data-cur') === 'gbp' ? 'gbp' : 'usd'; }
  function paintCur() {
    var c = cur();
    [].forEach.call(document.querySelectorAll('[data-cur-set]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-cur-set') === c ? 'true' : 'false'); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-cur-set]'); if (!b) return;
    var c = b.getAttribute('data-cur-set') === 'gbp' ? 'gbp' : 'usd';
    html.setAttribute('data-cur', c); put('bb:cur', c); paintCur();
    document.dispatchEvent(new CustomEvent('bb:cur', { detail: c }));
  });
  paintCur();
  window.BBCur = cur;

  /* ---------- clocks ---------- */
  function clocks() {
    [].forEach.call(document.querySelectorAll('[data-tz]'), function (el) {
      try { el.textContent = new Date().toLocaleTimeString('en-GB', { timeZone: el.getAttribute('data-tz'), hour: '2-digit', minute: '2-digit' }); } catch (e) {}
    });
  }
  clocks(); setInterval(clocks, 20000);

  /* ---------- the page you are on, marked in the bar ---------- */
  var here = location.pathname.replace(/\/$/, '') || '/';
  [].forEach.call(document.querySelectorAll('.bar-links a'), function (a) {
    var p = a.getAttribute('href');
    if (p !== '/' && (here === p || here.indexOf(p + '/') === 0)) a.setAttribute('aria-current', 'page');
  });

  /* ---------- analytics consent: version 2's small box, bottom left. The choice is kept (bb:consent) and a visitor who
     has answered is not asked again. On a phone the box sits beside the Harvey button; if it would cover the page's
     main button it lifts to sit just above it, checked when it appears, on resize and when scrolling comes to rest. ---------- */
  (function () {
    var KEY = 'bb:consent', bar = null, rest = 0;
    function set(v) {
      put(KEY, v);
      if (typeof window.gtag === 'function') window.gtag('consent', 'update', { analytics_storage: v === 'granted' ? 'granted' : 'denied' });
      if (bar) { bar.classList.remove('on'); var b = bar; bar = null; setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 400); }
    }
    // the page's main buttons: filled ones (an outline .sec button can sit under the box)
    var MAIN = 'main .btn:not(.sec), main .sub-btn';
    function place() {
      if (!bar) return;
      var was = bar.style.bottom, tr = bar.style.transition, vh = document.documentElement.clientHeight, want = '';
      bar.style.transition = 'none'; bar.style.bottom = '';
      if (window.innerWidth <= 820) for (var n = 0; n < 4; n++) {
        var cs = getComputedStyle(bar), bot = parseFloat(cs.bottom), h = bar.offsetHeight, l = parseFloat(cs.left), r = l + bar.offsetWidth, t = vh - bot - h, b = vh - bot, top = Infinity;
        [].forEach.call(document.querySelectorAll(MAIN), function (x) { var q = x.getBoundingClientRect(); if (q.width && q.bottom > t - 8 && q.top < b + 8 && q.right > l && q.left < r) top = Math.min(top, q.top); });
        if (top === Infinity) break;
        var lift = vh - top + 12;
        if (lift + h > vh - 76) { want = ''; break; } // no room above the button: stay at the foot
        want = lift + 'px'; bar.style.bottom = want;
      }
      bar.style.bottom = was; void bar.offsetHeight; bar.style.transition = tr; bar.style.bottom = want;
    }
    function settle() { clearTimeout(rest); rest = setTimeout(place, 160); }
    function show() {
      if (bar) return;
      bar = document.createElement('div'); bar.className = 'ck-bar'; bar.setAttribute('role', 'dialog'); bar.setAttribute('aria-label', 'Analytics cookies');
      bar.innerHTML = '<p>OK to use analytics cookies? They show which pages are useful. Nothing is used for advertising. <a href="/privacy">Privacy</a></p><div class="ck-b"><button type="button" class="no">No thanks</button><button type="button" class="yes">Accept</button></div>';
      bar.querySelector('.yes').addEventListener('click', function () { set('granted'); });
      bar.querySelector('.no').addEventListener('click', function () { set('denied'); });
      document.body.appendChild(bar);
      place();
      requestAnimationFrame(function () { requestAnimationFrame(function () { if (bar) bar.classList.add('on'); }); });
    }
    window.addEventListener('scroll', function () { if (bar) settle(); }, { passive: true });
    window.addEventListener('resize', function () { if (bar) settle(); });
    document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('[data-cookie-settings]'); if (a) { e.preventDefault(); show(); } });
    if (!get(KEY) && typeof window.gtag === 'function' && /(^|\.)benjaminbrown\.co$/.test(location.hostname)) setTimeout(show, 1200);
  })();

  /* ---------- the Harvey button steps aside: on a phone it sits over the page's right edge, so whenever a control, a
     section label, a heading or anything marked data-fab-clear is under it, it slides out of the way until the page moves on (Harvey stays in the menu) ---------- */
  (function () {
    var fab = document.querySelector('.fab');
    if (!fab || !document.elementsFromPoint) return;
    var SEL = 'a,button,input,select,textarea,label,summary,[role=tab],[role=button],[tabindex],.lbl,h1,h2,h3,[data-fab-clear]';
    var queued = false;
    function covered() {
      var r = fab.getBoundingClientRect(), pad = 6, pts = [];
      for (var gx = 0; gx < 4; gx++) for (var gy = 0; gy < 4; gy++) {
        pts.push([r.left - pad + (r.width + pad * 2) * gx / 3, r.top - pad + (r.height + pad * 2) * gy / 3]);
      }
      for (var i = 0; i < pts.length; i++) {
        var els = document.elementsFromPoint(Math.min(window.innerWidth - 1, Math.max(0, pts[i][0])), Math.min(window.innerHeight - 1, Math.max(0, pts[i][1])));
        for (var k = 0; k < els.length; k++) {
          var el = els[k];
          if (el === fab || fab.contains(el) || el === document.body || el === document.documentElement) continue;
          if (el.closest && el.closest('.bar,.bbh,.bbn,.bbk,.ck-bar')) break;
          if (el.closest && el.closest(SEL)) return true;
        }
      }
      return false;
    }
    function check() {
      queued = false;
      // Measured where the button rests, so a hidden button still knows when the way is clear.
      fab.classList.toggle('fab-away', window.innerWidth < 821 && covered());
    }
    function queue() { if (!queued) { queued = true; requestAnimationFrame(check); } }
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    document.addEventListener('click', function () { setTimeout(queue, 350); });
    window.addEventListener('load', queue);
    queue();
  })();

  /* ---------- analytics events: an action happened (a form sent, the chat opened), never what was written ---------- */
  (function () {
    function track(name, params) { try { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); } catch (e) {} }
    window.BBTrack = track;
    var FORMS = { '/api/requests': 'request', '/api/discovery': 'discovery', '/api/bookings': 'coffee', '/api/subscribe': 'newsletter', '/api/calc-email': 'calculator' };
    var realFetch = window.fetch;
    if (!realFetch) return;
    window.fetch = function (input, init) {
      var p = realFetch.apply(this, arguments);
      try {
        var url = typeof input === 'string' ? input : (input && input.url) || '', path = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0], kind = FORMS[path];
        if (kind && init && String(init.method || '').toUpperCase() === 'POST') {
          p.then(function (r) { if (r && r.ok) { if (kind === 'newsletter') track('newsletter_signup'); else track('generate_lead', { lead_type: kind }); } }).catch(function () {});
        }
      } catch (e) {}
      return p;
    };
  })();
})();
