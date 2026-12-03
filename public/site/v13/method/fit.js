/* Consolidated homepage: scale the method list to fit, but never below MIN so the text stays readable.
   If the tallest stage still does not fit at MIN, the open stage's contents scroll inside the card. */
(function () {
var root = document.querySelector('.ms'); if (!root) return;
var stick = root.querySelector('.ms-stick'), ui = root.querySelector('.ms-ui');
var inners = [].slice.call(root.querySelectorAll('.ms-bd')).map(function (b) { return b.firstElementChild; });
var wide = matchMedia('(min-width: 861px)'), MIN = 0.86;
function fit() {
  ui.style.transform = ''; ui.style.transformOrigin = ''; ui.style.marginBottom = '';
  inners.forEach(function (d) { d.style.maxHeight = ''; d.style.overflowY = ''; });
  if (!wide.matches) return;
  var open = root.querySelector('.ms-it.on .ms-bd');
  var openH = open ? open.getBoundingClientRect().height : 0;
  var tallest = Math.max.apply(null, inners.map(function (d) { return d.scrollHeight; }));
  var u = ui.getBoundingClientRect(), s = stick.getBoundingClientRect();
  var GAP = Math.max(56, Math.min(96, s.height * 0.09));
  var base = u.height - openH, room = s.bottom - u.top - GAP;
  var k = Math.max(MIN, Math.min(1, room / (base + tallest)));
  var cap = room / k - base;
  if (cap < tallest) inners.forEach(function (d) { d.style.maxHeight = Math.max(64, cap) + 'px'; d.style.overflowY = 'auto'; });
  if (k < 0.999) { ui.style.transformOrigin = '0 0'; ui.style.transform = 'scale(' + k.toFixed(4) + ')'; ui.style.marginBottom = -(ui.offsetHeight * (1 - k)) + 'px'; }
}
var t; function soon() { clearTimeout(t); t = setTimeout(fit, 80); }
addEventListener('resize', soon);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
addEventListener('load', fit);
fit();
})();
