/* v14 /one-percent: the parts that move. Plain script; the page reads in full without it (every number is already in the
   HTML at its starting value, for the default sliders: revenue 10m, margin 10%, multiple 5).
   1. The sum: three sliders and the view (one 1% gain, or 1% every month for a year) drive every figure. Money is drawn
      without its sign: both signs are in the page and the CSS shows the visitor's (site.js runs the £/$ switch).
      The sums: profit = revenue × margin; a 1% gain = 1% of revenue added to profit; value added = gain × multiple.
      Prices up 1% adds 1% of revenue; costs down 1% adds 1% of costs (revenue × (1 − margin)).
      A year of monthly gains: the headline adds 1% of revenue twelve times (12%). Price rises compound on each other
      (1.01^12 − 1 of revenue); cost cuts come off a shrinking bill (1 − 0.99^12 of costs).
   2. Keep the numbers: the email form posts the sum as set to /api/calc-email (its words for each state are in the page;
      data-state on the form picks the one shown).
   Nothing here moves by itself, so reduced motion needs no special case. */
(function () {
  'use strict';
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  var sec = $('#sum');
  var inputs = { turnover: $('#one-t'), margin: $('#one-m'), multiple: $('#one-x') };
  if (!sec || !inputs.turnover) return;

  /* ---------- 1. the sum ---------- */
  function put(key, text) { $$('[data-o="' + key + '"] > span').forEach(function (el) { el.textContent = text; }); }
  function short(n) { return n >= 1e6 ? parseFloat((n / 1e6).toFixed(n >= 1e8 ? 0 : 2)) + 'm' : Math.round(n / 1000) + 'k'; }
  function money(n) { return Math.round(n).toLocaleString('en-US'); }
  function pct(n) { return '+' + Math.round(n * 10) / 10 + '%'; }
  function mode() { return sec.getAttribute('data-mode') === 'year' ? 'year' : 'one'; }
  function vals() {
    return {
      t: Number(inputs.turnover.value) || 10,
      m: Number(inputs.margin.value) || 10,
      x: Number(inputs.multiple.value) || 5
    };
  }
  function update() {
    var v = vals(), year = mode() === 'year';
    var T = v.t * 1e6, E = T * v.m / 100, C = T - E;
    var added = year ? T * 0.12 : T * 0.01;
    var priceAdd = year ? T * (Math.pow(1.01, 12) - 1) : T * 0.01;
    var costAdd = year ? C * (1 - Math.pow(0.99, 12)) : C * 0.01;
    put('turnover', v.t + 'm');
    put('margin', v.m + '%');
    put('multiple', (v.x % 1 ? v.x.toFixed(1) : v.x) + '×');
    put('ebitda', short(E));
    put('valuation', short(E * v.x));
    put('added', money(added));
    put('up', pct(added / E * 100));
    put('value', money(added * v.x));
    put('newValue', short((E + added) * v.x));
    put('costAdd', money(costAdd));
    put('costUp', pct(costAdd / E * 100));
    put('costValue', short(costAdd * v.x));
    put('priceAdd', money(priceAdd));
    put('priceUp', pct(priceAdd / E * 100));
    put('priceValue', short(priceAdd * v.x));
    put('costShare', (100 - v.m) + '%');
    // what a screen reader says for each slider: the value as shown, with only the visitor's currency sign
    var sign = document.documentElement.getAttribute('data-cur') === 'gbp' ? '£' : '$';
    inputs.turnover.setAttribute('aria-valuetext', sign + v.t + 'm');
    inputs.margin.setAttribute('aria-valuetext', v.m + '%');
    inputs.multiple.setAttribute('aria-valuetext', (v.x % 1 ? v.x.toFixed(1) : v.x) + ' times');
  }
  Object.keys(inputs).forEach(function (k) { inputs[k].addEventListener('input', update); });
  $$('[data-mode-set]', sec).forEach(function (b) {
    b.addEventListener('click', function () {
      var m = b.getAttribute('data-mode-set') === 'year' ? 'year' : 'one';
      sec.setAttribute('data-mode', m);
      $$('[data-mode-set]', sec).forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
      update();
    });
  });
  update();
  // the £/$ switch (site.js) changes <html data-cur>: say the new sign on the sliders too
  if (window.MutationObserver) new MutationObserver(update).observe(document.documentElement, { attributes: true, attributeFilter: ['data-cur'] });

  /* ---------- 2. keep the numbers ---------- */
  var form = $('#op-mail');
  if (!form) return;
  var field = $('#one-mail', form), go = $('.op-mail-go', form), errText = $('[data-err]', form), errPlain = errText.textContent;
  function state(s) { form.setAttribute('data-state', s); }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var email = field.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { state('bad'); field.focus(); return; }
    var v = vals();
    var body = {
      email: email,
      currency: document.documentElement.getAttribute('data-cur') === 'gbp' ? 'gbp' : 'usd',
      revenue: v.t * 1e6, margin: v.m, multiple: v.x,   // revenue in full; margin as a percentage
      page: location.pathname
    };
    state('busy'); go.disabled = true;
    fetch('/api/calc-email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) {
        go.disabled = false;
        if (x.ok && !x.j.error) { state('ok'); return; }
        errText.textContent = x.j.error ? String(x.j.error) : errPlain;   // the server's own words when it gives them
        state('err');
      })
      .catch(function () { go.disabled = false; errText.textContent = errPlain; state('err'); });
  });
})();
