/* v14 scorecard, used by /method (the home page has its own, home.js part 2). Plain script; the list, the scores and the open area's detail are
   all in the HTML, and the detail for every area is in the JSON block inside the scorecard
   (<script type="application/json">). Each scorecard on the page ([data-sc]) gets:
   - sort: method order or biggest gap first (the [data-sort] buttons near it);
   - pick an area: on a desktop hover, focus or click shows it in the detail beside the list; on a phone a tap opens it
     under its row, like an accordion, and a second tap closes it;
   - previous and next ([data-step] in the detail).
   A scorecard marked data-sc-acc opens the detail under its row at every width (the method page's full-width rows).
   The area open at first is the item marked is-on in the HTML. */
(function () {
  'use strict';
  var wide = window.matchMedia ? window.matchMedia('(min-width: 1024px)') : { matches: true, addEventListener: function () {} };
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  var SPAN = { Direction: '01–02', Foundations: '03–05', Customer: '06–09', Build: '10' };
  var NOTE = { 'Behind': 'Work starts here', 'In step': 'Keep pace', 'Ahead': 'Hold steady' };

  function init(sc) {
    var data = $('script[type="application/json"]', sc) || $('#sc-data');
    if (!data) return;
    var A = JSON.parse(data.textContent), list = $('.sc-list', sc), detail = $('.sc-detail', sc);
    if (!list || !detail) return;
    var acc = sc.hasAttribute('data-sc-acc');
    var scope = sc.closest('[data-sc-root]') || sc.parentNode.parentNode;
    var items = $$('.sc-item', sc), groups = {}, sort = 'order', made = {};
    var first = items.filter(function (it) { return it.classList.contains('is-on'); })[0];
    var start = first ? Number(first.getAttribute('data-i')) : 0, sel = start;
    function side() { return !acc && wide.matches; }
    $$('.sc-g', sc).forEach(function (g) { groups[g.getAttribute('data-g')] = g; });
    function head(label, span) {
      var key = sort + ':' + label, g = made[key];
      if (!g) { g = document.createElement('li'); g.className = 'sc-g'; made[key] = g; }
      g.innerHTML = label + '<span>' + span + '</span>';
      return g;
    }
    function order() {
      var idx = A.map(function (a, i) { return i; });
      if (sort === 'gap') {
        idx = [];
        ['Behind', 'In step', 'Ahead'].forEach(function (p) {
          A.map(function (a, i) { return i; }).filter(function (i) { return A[i].pace === p; })
            .sort(function (x, y) { return (A[y].target - A[y].today) - (A[x].target - A[x].today) || x - y; })
            .forEach(function (i) { idx.push(i); });
        });
      }
      return idx;
    }
    function gapWord(a) { var g = a.target - a.today; return g === 1 ? '1 point' : g + ' points'; }
    function col(a) { return a.pace === 'Behind' ? 'sig' : a.pace === 'Ahead' ? 'ink' : 'mute'; }
    function pace(a) { return a.pace === 'Behind' ? 'Behind pace, so it moves to the front of the queue.' : a.pace === 'Ahead' ? 'Ahead of the rest. Pushing it harder would strain the areas behind it.' : 'In step with the rest of the business.'; }
    function fill() {
      var a = A[sel]; if (!a) return;
      function d(k, v, cls) {
        var el = $('[data-d="' + k + '"]', detail);
        if (el) { el.textContent = v; if (cls) el.className = cls; }
      }
      d('n', a.n); d('group', a.group); d('name', a.name); d('metric', a.metric); d('today', a.today); d('target', a.target);
      d('gap', gapWord(a), col(a)); d('gap2', gapWord(a), col(a));
      d('pace', pace(a)); d('mean', a.mean); d('move', a.move);
      $$('.sc-d-blocks i', detail).forEach(function (b, k) { b.className = k < a.today ? 'b-ink' : k < a.target ? (a.pace === 'Behind' ? 'b-red' : 'b-grey') : ''; });
    }
    function paint() {
      items.forEach(function (it) {
        var on = Number(it.getAttribute('data-i')) === sel;
        it.classList.toggle('is-on', on);
        $('.sc-row', it).setAttribute('aria-expanded', on ? 'true' : 'false');
      });
      // a phone (or a data-sc-acc scorecard) shows the detail under its row; a desktop keeps it beside the list
      var open = items.filter(function (it) { return Number(it.getAttribute('data-i')) === sel; })[0];
      if (side()) { if (detail.parentNode !== sc) sc.insertBefore(detail, list.nextSibling); detail.hidden = false; }
      else if (open) { open.appendChild(detail); detail.hidden = false; }
      else detail.hidden = true;
      fill();
    }
    function arrange() {
      var nodes = [], last = null;
      order().forEach(function (i) {
        var a = A[i], g = sort === 'gap' ? a.pace : a.group;
        if (g !== last) { nodes.push(sort === 'gap' ? head(g, NOTE[g]) : (groups[g] || head(g, SPAN[g]))); last = g; }
        nodes.push(items[i]);
      });
      nodes.forEach(function (n) { list.appendChild(n); });
      $$('.sc-g', list).forEach(function (g) { if (nodes.indexOf(g) < 0) g.remove(); });
      $$('[data-sort]', scope).forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-sort') === sort ? 'true' : 'false'); });
    }
    function pick(i, toggle) {
      if (toggle && !side() && i === sel) sel = -1; else sel = i;
      paint();
    }
    items.forEach(function (it) {
      var i = Number(it.getAttribute('data-i')), row = $('.sc-row', it);
      row.addEventListener('click', function () { pick(i, true); });
      row.addEventListener('focus', function () { if (side() && sel !== i) pick(i); });
      row.addEventListener('mouseenter', function () { if (side() && sel !== i) pick(i); });
    });
    $$('[data-sort]', scope).forEach(function (b) {
      b.addEventListener('click', function () { sort = b.getAttribute('data-sort'); arrange(); paint(); });
    });
    $$('[data-step]', detail).forEach(function (b) {
      b.addEventListener('click', function () {
        var o = order(), at = o.indexOf(sel), n = o.length;
        pick(o[((at < 0 ? 0 : at) + Number(b.getAttribute('data-step')) + n) % n]);
      });
    });
    if (wide.addEventListener) wide.addEventListener('change', function () { if (sel < 0 && side()) sel = start; paint(); });
    paint();
  }

  $$('[data-sc]').forEach(init);
})();
