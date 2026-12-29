/* v14 /method, clear version: the scorecard example. Every row (button.r) is followed by its detail (div.det), all in
   the HTML; the one not hidden is open at first (Customer support). A click or tap on a row opens its detail under it
   and closes the others; a second click closes it. "Previous area" and "Next area" in a detail open the one before or
   after (round the ends) and move the focus to its row. Nothing else changes: the words are the page's. */
(function () {
  'use strict';
  var box = document.querySelector('[data-scd]');
  if (!box) return;
  var rows = Array.prototype.slice.call(box.querySelectorAll('button.r'));
  function det(row) { return document.getElementById(row.getAttribute('aria-controls')); }
  function open(i) {
    rows.forEach(function (row, k) {
      var on = k === i;
      row.setAttribute('aria-expanded', on ? 'true' : 'false');
      var d = det(row);
      if (d) d.hidden = !on;
    });
  }
  rows.forEach(function (row, i) {
    row.addEventListener('click', function () { open(row.getAttribute('aria-expanded') === 'true' ? -1 : i); });
    var d = det(row);
    if (!d) return;
    Array.prototype.forEach.call(d.querySelectorAll('[data-step]'), function (b) {
      b.addEventListener('click', function () {
        var j = (i + Number(b.getAttribute('data-step')) + rows.length) % rows.length;
        open(j);
        rows[j].focus();
      });
    });
  });
})();
