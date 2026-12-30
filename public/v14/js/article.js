/* v14 Notes article · the contents list follows the reader, and the Copy buttons on prompt blocks.
   Ported from the earlier design (public/site/v13/site.js, "Journal: a Copy button…"): a .ax-copy button copies the
   <code> or [data-copy] beside it (without its quote marks), then reads "Copied" for a moment. The button's own text is
   in the article; its "Copied" word is the button's data-done, added by src/lib/v14-journal.ts. */
(function () {
  var d = document;

  /* ---------- copy buttons ---------- */
  [].forEach.call(d.querySelectorAll('.ax-body .ax-copy'), function (b) {
    var idle = b.textContent, done = b.getAttribute('data-done') || idle, t0;
    b.setAttribute('aria-live', 'polite');
    b.addEventListener('click', function () {
      var src = b.parentNode.querySelector('code,[data-copy]');
      if (!src) return;
      var text = src.textContent.trim().replace(/^[“"]|[”"]$/g, '');
      var ok = function () { b.textContent = done; b.classList.add('on'); clearTimeout(t0); t0 = setTimeout(function () { b.textContent = idle; b.classList.remove('on'); }, 1800); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, ok);
      else {
        var ta = d.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        d.body.appendChild(ta); ta.select(); try { d.execCommand('copy'); } catch (e) {} d.body.removeChild(ta); ok();
      }
    });
  });

  /* ---------- side list: the section being read is marked (aria-current; article.css shows it semibold) ---------- */
  var toc = d.querySelector('.ax-toc');
  if (!toc) return;
  var links = [].slice.call(toc.querySelectorAll('a')),
    heads = links.map(function (a) { return d.getElementById(a.getAttribute('href').slice(1)); }),
    last = -2, raf = 0;
  function tick() {
    raf = 0;
    var y = innerHeight * 0.35, cur = 0; // the first section is the one being read until another reaches the line
    heads.forEach(function (h, i) { if (h && h.getBoundingClientRect().top < y) cur = i; });
    if (cur === last) return;
    last = cur;
    links.forEach(function (a, i) {
      if (i === cur) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
    });
  }
  addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(tick); }, { passive: true });
  addEventListener('resize', tick);
  tick();
})();
