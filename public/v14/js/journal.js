/* v14 Notes · the newsletter form (/journal, every article, the home page) and, on /journal, the filters by tag.
   Words come from the page: the button's data-idle/busy/done/again labels (written into its [data-lab] when it has one,
   so an arrow beside the word stays), the [data-sub-ok] line, and the error line's
   data-default (or the server's own message). Posts { email } to /api/subscribe, as the earlier design did; the bot check
   (public/site/v13/vendor/botid.js) covers that address, and site.js records a sent form as newsletter_signup. */
(function () {
  var d = document;

  /* ---------- subscribe ---------- */
  [].forEach.call(d.querySelectorAll('form[data-sub]'), function (f) {
    var input = f.querySelector('input[type="email"]'), btn = f.querySelector('button[type="submit"]'),
      ok = f.querySelector('[data-sub-ok]'), err = f.querySelector('[data-sub-err]'), note = f.querySelector('[data-sub-note]');
    var lab = btn.querySelector('[data-lab]') || btn;
    function label(k) { lab.textContent = btn.getAttribute('data-' + k) || lab.textContent; }
    function show(el, on) { if (el) el.hidden = !on; }
    function fail(msg) {
      label('again');
      if (err) { err.textContent = msg || err.getAttribute('data-default'); show(err, true); }
      show(note, false);
      input.setAttribute('aria-invalid', 'true');
    }
    input.addEventListener('input', function () {
      input.removeAttribute('aria-invalid'); show(err, false);
      if (lab.textContent !== btn.getAttribute('data-idle') && !btn.disabled) label('idle');
    });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (btn.disabled) return;
      var v = input.value.trim();
      show(ok, false); show(err, false);
      if (!v || !input.checkValidity()) { fail(err && err.getAttribute('data-invalid')); input.focus(); return; }
      btn.disabled = true; label('busy');
      fetch('/api/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: v }) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          btn.disabled = false;
          if (x.ok) { input.value = ''; label('done'); show(note, false); show(ok, true); }
          else fail(x.j && x.j.error);
        })
        .catch(function () { btn.disabled = false; fail(); });
    });
  });

  /* ---------- /journal filters: by tag (data-tag on each button and card) ---------- */
  var group = d.querySelector('.jx-filt'), grid = d.getElementById('jn-grid');
  if (!group || !grid) return;
  var buttons = [].slice.call(group.querySelectorAll('button[data-tag]')),
    cards = [].slice.call(grid.children),
    count = d.getElementById('jn-count'), empty = d.getElementById('jn-empty');
  // addresses from the earlier filters (by category) still open on the nearest tag
  var OLD = { 'the-1': 'guides', journal: 'all' };
  function pick(tag, scroll) {
    if (OLD[tag]) tag = OLD[tag];
    if (!buttons.some(function (b) { return b.getAttribute('data-tag') === tag; })) tag = 'all';
    var n = 0;
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-tag') === tag)); });
    cards.forEach(function (c) { var on = tag === 'all' || c.getAttribute('data-tag') === tag; c.hidden = !on; if (on) n++; });
    if (count) count.textContent = n === 1 ? count.getAttribute('data-one') : count.getAttribute('data-many').replace('{n}', n);
    if (empty) empty.hidden = n > 0;
    try { history.replaceState(null, '', tag === 'all' ? location.pathname : location.pathname + '?c=' + tag + '#entries'); } catch (e) {}
    if (scroll) d.getElementById('entries').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  buttons.forEach(function (b) { b.addEventListener('click', function () { pick(b.getAttribute('data-tag'), false); }); });
  [].forEach.call(d.querySelectorAll('[data-filter]'), function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); pick(a.getAttribute('data-filter'), true); });
  });
  var m = /[?&]c=([a-z0-9-]+)/.exec(location.search);
  if (m) pick(m[1], false);
})();
