/* The "1% sum" scene on the home page: a fallback for its scroll animation.
   The scene is animated in CSS, tied to the scroll position (assets/css/motion.css, .bbm-one): the big 1% arrives, then
   grows and fades while the line beside it drops away. That needs scroll-driven CSS animations, which not every browser
   has. Where the browser lacks them, or where they are present but are not moving, this file plays the same three
   movements from the scroll position instead. Where the CSS works it stays in charge and this file only watches.
   With reduced motion this file does nothing, like the CSS. */
(function () {
  'use strict';
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.Element || !Element.prototype.animate) return;
  var byScript = !(window.CSS && CSS.supports && CSS.supports('animation-timeline: view()'));
  var scene = null, parts = null, frame = 0;

  function visibleScene() {
    var all = document.querySelectorAll('.bbm-scene-one');
    for (var i = 0; i < all.length; i++) if (all[i].getBoundingClientRect().width > 0) return all[i];
    return null;
  }
  // one paused animation per moving element; its clock is set from the scroll position
  function make(root, selector, keyframes) {
    var el = root.querySelector(selector);
    if (!el) return null;
    var a = el.animate(keyframes, { duration: 1000, fill: 'both', easing: 'linear' });
    a.pause();
    return a;
  }
  function build(root) {
    return {
      arrive: make(root, '.bbm-one-in', [{ opacity: 0, transform: 'scale(.7)', easing: 'cubic-bezier(.2,.7,.2,1)' }, { opacity: 1, transform: 'scale(1)' }]),
      grow: make(root, '.bbm-one', [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(3.2)', opacity: 0.08 }]),
      line: make(root, '.bbm-one-sub', [{ opacity: 1, transform: 'translateY(0px)' }, { opacity: 0, transform: 'translateY(40px)' }])
    };
  }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function set(a, t) { if (a) a.currentTime = clamp(t) * 1000; }
  function update() {
    frame = 0;
    var s = visibleScene();
    if (!s) return;
    var r = s.getBoundingClientRect(), vh = window.innerHeight;
    var entering = (vh - r.top) / vh;                          // 0 as the scene's top reaches the bottom of the window, 1 at the top
    var pinned = r.height > vh ? -r.top / (r.height - vh) : 0;  // 0 when it pins, 1 when it lets go
    if (!byScript) {
      // the CSS should have the 1% well on its way by now; if it has not moved at all, take over
      var one = s.querySelector('.bbm-one');
      if (one && pinned > 0.08 && pinned < 0.9) {
        var t = getComputedStyle(one).transform;
        if (t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)') byScript = true;
      }
      if (!byScript) return;
    }
    if (s !== scene || !parts || (parts.grow && !parts.grow.effect.target.isConnected)) { scene = s; parts = build(s); }
    set(parts.arrive, (entering - 0.35) / 0.65);               // the same ranges as the CSS: entry 35% to 100%,
    set(parts.grow, pinned / 0.55);                            // contain 0% to 55%,
    set(parts.line, pinned / 0.25);                            // and contain 0% to 25%
  }
  function poke() { if (!frame) frame = requestAnimationFrame(update); }

  window.addEventListener('scroll', poke, { passive: true });
  window.addEventListener('resize', function () { poke(); setTimeout(poke, 300); });
  window.addEventListener('pageshow', poke);
  var tries = 0, wait = setInterval(function () { poke(); if (visibleScene() || ++tries > 60) clearInterval(wait); }, 150);   // the page is drawn after load
})();
