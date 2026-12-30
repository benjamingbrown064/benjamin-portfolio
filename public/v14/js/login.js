/* v14 · /login, the client sign-in (version 2). Front end only, as before (19 Nov 2026): it checks the fields and
   shows its four views (sign in, reset, link sent, signed in), but nothing is sent anywhere yet. Changing view moves
   focus to the new view's heading. The page is noindex and not linked. Every word is in the page. */
(function () {
  var root = document.querySelector('.lg-l'); if (!root) return;
  var views = root.querySelectorAll('.lg-v'), pw = document.getElementById('lg-pw'), sh = root.querySelector('.lg-show');
  function $(id) { return document.getElementById(id); }
  function go(v) {
    views.forEach(function (x) { x.hidden = x.dataset.v !== v; });
    var h = root.querySelector('.lg-v[data-v="' + v + '"] .lg-h'); if (h) h.focus({ preventScroll: true });
  }
  function ok(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()); }
  // show or clear a field's message; returns true when the field is wrong
  function flag(inp, bad) {
    $(inp.id + '-e').hidden = !bad;
    if (bad) inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid');
    return bad;
  }
  function busy(btn, then) { btn.setAttribute('aria-busy', 'true'); setTimeout(function () { btn.removeAttribute('aria-busy'); then(); }, 900); }
  root.addEventListener('click', function (e) {
    var g = e.target.closest('[data-go]'); if (!g) return;
    if (g.dataset.go === 'reset' && $('lg-em').value) $('lg-em2').value = $('lg-em').value;
    go(g.dataset.go);
  });
  sh.addEventListener('click', function () { var on = pw.type === 'password'; pw.type = on ? 'text' : 'password'; sh.textContent = on ? 'Hide' : 'Show'; sh.setAttribute('aria-pressed', String(on)); });
  ['lg-em', 'lg-pw', 'lg-em2'].forEach(function (id) { $(id).addEventListener('input', function () { flag($(id), false); }); });
  root.querySelector('[data-f="signin"]').addEventListener('submit', function (e) {
    e.preventDefault();
    var a = flag($('lg-em'), !ok($('lg-em').value)), b = flag(pw, !pw.value);
    if (a) { $('lg-em').focus(); return; } if (b) { pw.focus(); return; }
    busy(this.querySelector('[type=submit]'), function () { go('in'); });
  });
  root.querySelector('[data-magic]').addEventListener('click', function () {
    flag(pw, false);
    if (flag($('lg-em'), !ok($('lg-em').value))) { $('lg-em').focus(); return; }
    go('sent');
  });
  root.querySelector('[data-f="reset"]').addEventListener('submit', function (e) {
    e.preventDefault();
    if (flag($('lg-em2'), !ok($('lg-em2').value))) { $('lg-em2').focus(); return; }
    busy(this.querySelector('[type=submit]'), function () { go('sent'); });
  });
})();
