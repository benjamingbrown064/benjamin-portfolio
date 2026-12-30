/* Benjamin Brown: the script every page other than the home page shares.
   It is the home page's own behaviour, lifted out: the theme, the clocks, things rising into view, pen marks drawn
   stroke by stroke, the banner's opening, figures in and pounds or dollars. */
(() => {
  const root = document.documentElement, $ = id => document.getElementById(id);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // ---- theme: the visitor's last choice, else the device's
  const th = $('theme');
  const setTheme = t => { root.dataset.theme = t; const l = t === 'dark' ? 'Switch to the light theme' : 'Switch to the dark theme'; if (th) { th.setAttribute('aria-label', l); th.title = l; } };
  try { const saved = localStorage.getItem('bb:theme'); if (saved) setTheme(saved); } catch (e) {}
  if (!root.dataset.theme) setTheme(matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  if (th) th.addEventListener('click', () => { const t = root.dataset.theme === 'dark' ? 'light' : 'dark'; setTheme(t); try { localStorage.setItem('bb:theme', t); } catch (e) {} });

  // ---- the two studio clocks in the footer
  const clock = (id, tz) => { const el = $(id); if (!el) return; try { el.textContent = new Date().toLocaleTimeString('en-GB', {timeZone: tz, hour: '2-digit', minute: '2-digit'}); } catch (e) {} };
  const tick = () => { clock('t-york', 'Europe/London'); clock('t-cm', 'America/Los_Angeles'); document.querySelectorAll('[data-clock]').forEach(el => { try { el.textContent = new Date().toLocaleTimeString('en-GB', {timeZone: el.dataset.clock, hour: '2-digit', minute: '2-digit'}); } catch (e) {} }); };
  tick(); setInterval(tick, 20000);

  // ---- pen marks: each stroke gets a share of the time by its length, one after another, after the words are written
  const timeMarks = scope => scope.querySelectorAll('svg.mark').forEach(svg => {
    const ps = [...svg.querySelectorAll('path')], lens = ps.map(p => { try { return p.getTotalLength(); } catch (e) { return 1; } });
    const total = lens.reduce((a, b) => a + b, 0) || 1, words = svg.closest('.write') || svg.parentElement.querySelector('.write');
    let t = words ? 1.15 : .45;
    ps.forEach((p, i) => { const d = Math.max(.12, .9 * lens[i] / total);
      p.style.transitionDuration = d + 's'; p.style.transitionDelay = t + 's';
      p.style.transitionTimingFunction = i ? 'cubic-bezier(.2,.6,.3,1)' : 'cubic-bezier(.55,0,.35,1)'; t += d + .04; });
  });
  timeMarks(document);

  // ---- the banner plays once the display font is in (or after 1.2s): the photo settles, the words fill, the stop lands, the note is written
  const hero = document.querySelector('.hero');
  if (hero) (document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, wait(1200)]) : Promise.resolve()).then(() => requestAnimationFrame(() => {
    hero.classList.remove('pre'); const nb = hero.querySelector('.nb'); if (nb) setTimeout(() => nb.classList.add('in'), reduce ? 0 : 2250); }));

  // ---- things rise into view once
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), {threshold: .12, rootMargin: '0px 0px -4% 0px'});
  const watch = scope => scope.querySelectorAll('.rise').forEach(el => io.observe(el));
  watch(document);

  // ---- money. Results were earned in pounds; visitors outside the UK see them in dollars at one stated rate. Change it here.
  const FX = 1.32, M = {rev: [4.12, 'm'], gp: [1.74, 'm'], head: [515000, ''], headk: [515, 'k'], rec: [182, 'M']};
  const PRICES = {gbp: ['£5,000', '£18,000', '£9,500'], usd: ['$6,600', '$23,800', '$12,500']}, MIN = {gbp: '£3m', usd: '$4M'};
  const show = (k, c) => { const [v, u] = M[k], d = c === 'usd' ? v * FX : v, sym = c === 'usd' ? '$' : '£';
    return sym + (u === 'm' ? d.toFixed(2) + 'm' : u === 'M' ? Math.round(d) + 'M' : u === 'k' ? Math.round(d) + 'k' : (c === 'usd' ? Math.round(d / 1000) * 1000 : d).toLocaleString('en-GB')); };
  // UK visitors see pounds and everyone else sees dollars. The live site knows the visitor's country; these static pages
  // go by the device's time zone. The switch overrides the automatic choice and is remembered.
  let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  const inUK = /^(Europe\/(London|Belfast|Jersey|Guernsey|Isle_of_Man)|GB|GB-Eire)$/.test(tz);
  let kept = null; try { kept = localStorage.getItem('bb:cur'); } catch (e) {}
  const BB = window.BB = {cur: 'gbp', FX, reduce, watch, timeMarks, onCur: []};
  BB.setCur = c => { BB.cur = c;
    document.querySelectorAll('[data-cur]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cur === c));
    document.querySelectorAll('[data-p]').forEach(b => b.textContent = PRICES[c][+b.dataset.p]);
    document.querySelectorAll('[data-min]').forEach(b => b.textContent = MIN[c]);
    document.querySelectorAll('[data-m]').forEach(b => { b.textContent = show(b.dataset.m, c); b._final = b.textContent; });
    document.querySelectorAll('.fxn').forEach(n => { n.hidden = c !== 'usd'; n.textContent = n.dataset.text || 'Earned in pounds. Shown here in dollars at $' + FX + ' to £1.'; });
    BB.onCur.forEach(f => f(c)); };
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-cur]'); if (b) { BB.setCur(b.dataset.cur); try { localStorage.setItem('bb:cur', b.dataset.cur); } catch (x) {} } });
  addEventListener('keydown', e => { if (e.key === 'Tab' || e.key.startsWith('Arrow')) root.classList.add('kb'); });
  addEventListener('pointerdown', () => root.classList.remove('kb'));
  // pages with their own sums register on BB.onCur before this runs
  addEventListener('DOMContentLoaded', () => BB.setCur(kept === 'gbp' || kept === 'usd' ? kept : inUK ? 'gbp' : 'usd'));

  // ---- figures count up once, the first time they are on screen
  const cu = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; cu.unobserve(e.target);
    const el = e.target, final = el.textContent, m = final.match(/^(\D*)([\d.]+)(.*)$/); if (!m) return;
    const to = +m[2], dec = (m[2].split('.')[1] || '').length, t0 = performance.now(); el._final = final;
    const f = now => { if (el._final !== final) return;            // the currency changed part way: leave the new figure alone
      const p = Math.min(1, (now - t0) / 1000), v = to * (1 - Math.pow(1 - p, 3)); el.textContent = p < 1 ? m[1] + v.toFixed(dec) + m[3] : final; if (p < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }), {threshold: .6});
  if (!reduce) addEventListener('DOMContentLoaded', () => setTimeout(() => document.querySelectorAll('[data-count]').forEach(el => cu.observe(el)), 0));

  // ---- pictures of screens are drawn at a fixed size and scaled to the room they have
  const fit = () => document.querySelectorAll('.mock').forEach(m => { const inn = m.firstElementChild; if (!inn) return;
    const w = +m.dataset.w || inn.offsetWidth || 1; inn.style.zoom = Math.min(1, m.clientWidth / w); });
  fit(); addEventListener('resize', fit); addEventListener('load', fit);

  // ---- strips of tiles drag sideways with a mouse, as they swipe with a finger
  document.querySelectorAll('.hsc').forEach(s => { let x0 = null, l0 = 0, moved = false;
    s.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button) return; x0 = e.clientX; l0 = s.scrollLeft; moved = false; });
    addEventListener('pointermove', e => { if (x0 === null) return; const d = e.clientX - x0; if (Math.abs(d) > 4) { moved = true; s.classList.add('drag'); } s.scrollLeft = l0 - d; });
    addEventListener('pointerup', () => { x0 = null; setTimeout(() => s.classList.remove('drag'), 0); });
    s.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true); });
})();
