/* v14 · /login, the client sign-in by emailed code. A preview for now: it checks the fields and shows its three views
   (email, code, signed in), then opens the sample client area. Nothing is sent and nobody is really signed in.
   Changing view moves focus to the new view's heading. The page is noindex and not linked. Every word is in the page. */
(function () {
  var root = document.querySelector('.lg-l'); if (!root) return;
  var views = root.querySelectorAll('.lg-v');
  function $(id) { return document.getElementById(id); }
  function go(v) {
    views.forEach(function (x) { x.hidden = x.dataset.v !== v; });
    var h = root.querySelector('.lg-v[data-v="' + v + '"] .lg-h'); if (h) h.focus({ preventScroll: true });
  }
  // show or clear a field's message; returns true when the field is wrong
  function flag(inp, bad) {
    $(inp.id + '-e').hidden = !bad;
    if (bad) inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid');
    return bad;
  }
  function busy(btn, then) { btn.setAttribute('aria-busy', 'true'); setTimeout(function () { btn.removeAttribute('aria-busy'); then(); }, 600); }
  var em = $('lg-em'), code = $('lg-code');
  root.addEventListener('click', function (e) { var g = e.target.closest('[data-go]'); if (g) go(g.dataset.go); });
  em.addEventListener('input', function () { flag(em, false); });
  code.addEventListener('input', function () { code.value = code.value.replace(/\D/g, '').slice(0, 6); flag(code, false); });
  root.querySelector('[data-f="signin"]').addEventListener('submit', function (e) {
    e.preventDefault();
    if (flag(em, !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em.value.trim()))) { em.focus(); return; }
    busy(this.querySelector('[type=submit]'), function () { go('code'); });
  });
  root.querySelector('[data-f="code"]').addEventListener('submit', function (e) {
    e.preventDefault();
    if (flag(code, code.value.length !== 6)) { code.focus(); return; }
    go('in');
    setTimeout(function () { location.href = '/client'; }, 700);
  });
})();
