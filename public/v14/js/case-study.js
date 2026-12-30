/* v14 · the case studies (clear version). Two things, both only how things sit; every word is in the HTML.
   - WarrantyOS's product screens (.mock > .mo-stage) are drawn at the export's size (a 520px panel) and scaled down to
     the room they have, as the export does. Without this script the panel narrows instead.
   - The strips of screens (.rail) scroll sideways with a finger, a trackpad or the keyboard; here a mouse can drag them
     too. A drag does not count as a click on what is under it. */
(function () {
  'use strict';

  /* ---------- the product screens, scaled to fit ---------- */
  var mocks = document.querySelectorAll('.mock');
  function fit() {
    for (var i = 0; i < mocks.length; i++) {
      var m = mocks[i], inn = m.firstElementChild;
      if (!inn) continue;
      var w = +m.getAttribute('data-w') || 520;
      inn.style.width = w + 'px';
      inn.style.maxWidth = 'none';
      inn.style.zoom = String(Math.min(1, m.clientWidth / w));
    }
  }
  if (mocks.length) {
    fit();
    window.addEventListener('resize', fit);
    window.addEventListener('load', fit);
  }

  /* ---------- the strips drag sideways with a mouse ---------- */
  var rails = document.querySelectorAll('.rail');
  Array.prototype.forEach.call(rails, function (s) {
    var x0 = null, l0 = 0, moved = false;
    s.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button) return;
      x0 = e.clientX; l0 = s.scrollLeft; moved = false;
    });
    window.addEventListener('pointermove', function (e) {
      if (x0 === null) return;
      var d = e.clientX - x0;
      if (Math.abs(d) > 4) { moved = true; s.classList.add('drag'); }
      s.scrollLeft = l0 - d;
    });
    window.addEventListener('pointerup', function () {
      if (x0 === null) return;
      x0 = null;
      setTimeout(function () { s.classList.remove('drag'); }, 0);
    });
    s.addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
  });
})();
