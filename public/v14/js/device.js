/* The method device on the home page.
   Scrolling picks the chapter; a timer runs the motion. The ten parts go on as four blocks, one per chapter. This file adds or
   removes one block at a time at a fixed pace, so the build looks the same however fast or slowly the page is scrolled,
   and it tells the scene which chapter it is in so the caption and progress bar change with it.
   The motion itself is CSS (assets/css/motion.css, .bbd-on and data-ch).
   With reduced motion this file does nothing and the device shows finished. */
(function () {
  'use strict';
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var BLOCKS = [2, 5, 9, 10], STARTS = [0.135, 0.2925, 0.45, 0.6075], N = BLOCKS.length;
  var LAND = 850, GAP = 980, LIFT_GAP = 240, FIX = 1300;
  var shown = 0, fixed = false, screws = false, red = false, started = false, timer = 0, nextMove = 0, landed = 0, home = 0;

  // the device that is on screen (the page holds a phone and a desktop layout; only one is rendered)
  function device() {
    var all = document.querySelectorAll('.bbm-scene-dev .bbd');
    for (var i = 0; i < all.length; i++) if (all[i].getBoundingClientRect().width > 0) return all[i];
    return null;
  }
  // the chapter the scroll position is in: 0 before the scene arrives, 1 Direction ... 5 Scorecard
  function chapter(scene) {
    var run = scene.querySelector('.bbd-run');
    var top = scene.getBoundingClientRect().top, len = run ? run.getBoundingClientRect().height : 1600;
    var at = len > 0 ? -top / len : 0, ch = top <= window.innerHeight * 0.55 ? 1 : 0;
    for (var i = 0; i < STARTS.length; i++) if (at >= STARTS[i]) ch = i + 2;
    return ch;
  }
  function paint(root, scene, ch) {
    var fresh = !root.classList.contains('bbd-live');
    if (fresh) { root.classList.add('bbd-snap'); scene.classList.add('bbd-snap'); root.classList.add('bbd-live'); scene.classList.add('bbd-timed'); }
    var parts = shown ? BLOCKS[shown - 1] : 0, i, els;
    for (i = 1; i <= N; i++) { els = root.querySelectorAll('.bbd-g' + i); if (els[0]) els[0].classList.toggle('bbd-on', i <= shown); }
    for (i = 1; i <= BLOCKS[N - 1]; i++) {
      els = root.querySelectorAll('.bbd-t' + i);
      for (var j = 0; j < els.length; j++) els[j].classList.toggle('bbd-on', i <= parts);
    }
    root.classList.toggle('bbd-red', red);
    root.classList.toggle('bbd-fixing', screws);         // only when they were driven in on this visit, not when the page opens here
    if (scene.getAttribute('data-ch') !== String(ch)) scene.setAttribute('data-ch', ch);
    if (fresh) { root.getBoundingClientRect(); root.classList.remove('bbd-snap'); scene.classList.remove('bbd-snap'); }     // first paint: no motion
  }
  function tick() {
    timer = 0;
    var root = device();
    if (!root) return;
    var scene = root.closest('.bbm-scene-dev'), ch = chapter(scene), want = Math.min(ch, N), now = Date.now(), wait = 0;
    if (!started) {                                    // start wherever the page already is
      started = true; shown = want; fixed = red = ch > N;
    } else if (shown !== want) {
      if (now < nextMove) wait = nextMove - now;       // one block at a time, however the page is scrolled
      else if (shown < want) { shown++; wait = GAP; nextMove = now + GAP; landed = now + LAND; }
      else { red = false; shown--; wait = LIFT_GAP; nextMove = now + LIFT_GAP; }
    } else if (ch <= N) {                              // back out of the last step: screws and red are undone
      red = false; fixed = false; screws = false;
    } else if (!fixed) {                               // the last step: once the lid is down, the screws go in
      if (now >= landed) { fixed = true; screws = true; home = now + Math.round(FIX * 0.8); wait = home - now; }
      else wait = landed - now;
    } else if (!red) {                                 // and when they are home, the parts that are behind turn red
      if (now >= home) red = true;
      else wait = home - now;
    }
    paint(root, scene, ch);
    if (wait) timer = setTimeout(tick, Math.max(16, wait));
  }
  // a scroll always gets looked at straight away, even while a wait is running; the pace of the blocks is kept by nextMove
  function poke() { if (timer) clearTimeout(timer); timer = setTimeout(tick, 0); }

  window.addEventListener('scroll', poke, { passive: true });
  window.addEventListener('resize', function () { poke(); setTimeout(poke, 250); setTimeout(poke, 700); });
  window.addEventListener('pageshow', poke);
  var tries = 0, wait = setInterval(function () { poke(); if (device() || ++tries > 60) clearInterval(wait); }, 150);   // the page is drawn after load
})();
