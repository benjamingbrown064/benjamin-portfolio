/* The site menu (from the design export's menu.js; v14: links are the site's own addresses).
   A sheet that drops from behind the header and fills the screen. The header stays where it is, so the button that opened
   the menu is the button that closes it, in the same place. It is built outside the page's own layout and sized in real
   pixels, so it fits any screen: small phones, large phones, phones on their side, tablets and narrow desktop windows.

   Who sees the menu button: every phone and tablet layout (windows up to 820px wide), and desktop windows from 821px to
   1099px, where the links in the bar would be too small to read and are swapped for the button (see menu.css).
   From 1100px the bar shows its links and there is no button.

   PAGES is the list. Each entry is [file, name, a line about it]; `also` lists pages that count as being inside it. */
(function () {
  'use strict';
  var PAGES = [
    { href: '/work', name: 'The work', note: 'Products designed, built and run' },
    { href: '/method', name: 'The method', note: 'Ten questions, asked in order' },
    { href: '/one-percent', name: 'What 1% is worth', note: 'Three numbers in' },
    { href: '/journal', name: 'Notes', note: 'From the workshop' },
    { href: '/about', name: 'About', note: 'York to Orange County' },
    { href: '/founders', name: 'For founders', note: 'Building from scratch?' }
  ];
  var ICON = {"send": "M14.0 92.0 L222.0 18.0 L89.6 137.6ZM222.0 18.0 L148.0 226.0 L102.4 150.4Z", "chat": "M218.7 35.0 L217.1 32.9 L215.0 31.3 L212.6 30.3 L210.0 30.0 L30.0 30.0 L27.4 30.3 L25.0 31.3 L22.9 32.9 L21.3 35.0 L20.3 37.4 L20.0 40.0 L20.0 160.0 L20.3 162.6 L21.3 165.0 L22.9 167.1 L25.0 168.7 L27.4 169.7 L30.0 170.0 L60.0 170.0 L60.0 220.0 L114.2 170.0 L210.0 170.0 L212.6 169.7 L215.0 168.7 L217.1 167.1 L218.7 165.0 L219.7 162.6 L220.0 160.0 L220.0 40.0 L219.7 37.4ZM180.0 72.0 L180.0 88.0 L60.0 88.0 L60.0 72.0ZM140.0 112.0 L140.0 128.0 L60.0 128.0 L60.0 112.0Z", "arrow-right": "M30.0 104.0 L30.0 136.0 L125.0 136.0 L125.0 195.0 L215.0 120.0 L125.0 45.0 L125.0 104.0Z", "target": "M218.0 27.5 L215.6 24.4 L212.5 22.0 L208.9 20.5 L205.0 20.0 L35.0 20.0 L31.1 20.5 L27.5 22.0 L24.4 24.4 L22.0 27.5 L20.5 31.1 L20.0 35.0 L20.0 205.0 L20.5 208.9 L22.0 212.5 L24.4 215.6 L27.5 218.0 L31.1 219.5 L35.0 220.0 L205.0 220.0 L208.9 219.5 L212.5 218.0 L215.6 215.6 L218.0 212.5 L219.5 208.9 L220.0 205.0 L220.0 35.0 L219.5 31.1ZM185.7 180.1 L184.9 182.0 L183.7 183.7 L182.0 184.9 L180.1 185.7 L178.0 186.0 L62.0 186.0 L59.9 185.7 L58.0 184.9 L56.3 183.7 L55.1 182.0 L54.3 180.1 L54.0 178.0 L54.0 62.0 L54.3 59.9 L55.1 58.0 L56.3 56.3 L58.0 55.1 L59.9 54.3 L62.0 54.0 L178.0 54.0 L180.1 54.3 L182.0 55.1 L183.7 56.3 L184.9 58.0 L185.7 59.9 L186.0 62.0 L186.0 178.0ZM149.8 94.4 L149.2 93.0 L148.2 91.8 L147.0 90.8 L145.6 90.2 L144.0 90.0 L96.0 90.0 L94.4 90.2 L93.0 90.8 L91.8 91.8 L90.8 93.0 L90.2 94.4 L90.0 96.0 L90.0 144.0 L90.2 145.6 L90.8 147.0 L91.8 148.2 L93.0 149.2 L94.4 149.8 L96.0 150.0 L144.0 150.0 L145.6 149.8 L147.0 149.2 L148.2 148.2 L149.2 147.0 L149.8 145.6 L150.0 144.0 L150.0 96.0Z", "cup": "M44 96 L164 96 L164 112 L196 112 L204 120 L204 160 L196 168 L162 168 L150 204 L58 204 L44 168Z M164 132 L164 148 L184 148 L184 132Z M70 36 L88 36 L88 78 L70 78Z M110 36 L128 36 L128 78 L110 78Z"}, WORD = "<svg viewBox=\"0 0 1516 260\" preserveAspectRatio=\"xMidYMax meet\" aria-hidden=\"true\"><path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M159.5 0.2 L157.7 0.0 L7.0 0.0 L5.2 0.2 L3.5 0.9 L2.1 2.1 L0.9 3.5 L0.2 5.2 L0.0 7.0 L0.0 125.1 L0.0 127.1 L0.0 253.0 L0.2 254.8 L0.9 256.5 L2.1 257.9 L3.5 259.1 L5.2 259.8 L7.0 260.0 L173.0 260.0 L174.8 259.8 L176.5 259.1 L177.9 257.9 L179.1 256.5 L179.8 254.8 L180.0 253.0 L180.0 142.5 L128.2 126.1 L164.7 114.6 L164.7 7.0 L164.5 5.2 L163.8 3.5 L162.6 2.1 L161.2 0.9ZM59.4 57.0 L119.7 57.0 L119.7 69.0 L59.4 69.0ZM59.4 199.1 L59.4 187.1 L135.0 187.1 L135.0 199.1ZM338.5 0.9 L336.8 0.2 L335.0 0.0 L199.0 0.0 L197.2 0.2 L195.5 0.9 L194.1 2.1 L192.9 3.5 L192.2 5.2 L192.0 7.0 L192.0 253.0 L192.2 254.8 L192.9 256.5 L194.1 257.9 L195.5 259.1 L197.2 259.8 L199.0 260.0 L335.0 260.0 L336.8 259.8 L338.5 259.1 L339.9 257.9 L341.1 256.5 L341.8 254.8 L342.0 253.0 L342.0 188.0 L252.0 188.0 L252.0 176.0 L321.0 176.0 L321.0 84.0 L252.0 84.0 L252.0 72.0 L342.0 72.0 L342.0 7.0 L341.8 5.2 L341.1 3.5 L339.9 2.1ZM540.5 0.9 L538.8 0.2 L537.0 0.0 L483.2 0.0 L483.2 208.0 L460.6 0.0 L361.0 0.0 L359.2 0.2 L357.5 0.9 L356.1 2.1 L354.9 3.5 L354.2 5.2 L354.0 7.0 L354.0 253.0 L354.2 254.8 L354.9 256.5 L356.1 257.9 L357.5 259.1 L359.2 259.8 L361.0 260.0 L414.8 260.0 L414.8 52.0 L437.4 260.0 L537.0 260.0 L538.8 259.8 L540.5 259.1 L541.9 257.9 L543.1 256.5 L543.8 254.8 L544.0 253.0 L544.0 7.0 L543.8 5.2 L543.1 3.5 L541.9 2.1ZM692.5 0.9 L690.8 0.2 L689.0 0.0 L612.0 0.0 L612.0 171.6 L556.0 146.5 L556.0 253.0 L556.2 254.8 L556.9 256.5 L558.1 257.9 L559.5 259.1 L561.2 259.8 L563.0 260.0 L689.0 260.0 L690.8 259.8 L692.5 259.1 L693.9 257.9 L695.1 256.5 L695.8 254.8 L696.0 253.0 L696.0 7.0 L695.8 5.2 L695.1 3.5 L693.9 2.1ZM740.5 1.3 L740.1 1.9 L740.0 2.6 L708.4 256.6 L708.4 257.5 L708.7 258.3 L709.1 259.0 L709.8 259.5 L710.6 259.9 L711.4 260.0 L792.4 260.0 L803.0 156.0 L813.6 260.0 L894.6 260.0 L895.4 259.9 L896.2 259.5 L896.9 259.0 L897.3 258.3 L897.6 257.5 L897.6 256.6 L866.0 2.6 L865.9 1.9 L865.5 1.3 L865.0 0.8 L864.4 0.3 L863.8 0.1 L863.0 0.0 L743.0 0.0 L742.2 0.1 L741.6 0.3 L741.0 0.8ZM803.0 52.0 L811.6 114.4 L794.4 114.4ZM1156.5 0.9 L1154.8 0.2 L1153.0 0.0 L1052.8 0.0 L1035.0 156.0 L1017.2 0.0 L917.0 0.0 L915.2 0.2 L913.5 0.9 L912.1 2.1 L910.9 3.5 L910.2 5.2 L910.0 7.0 L910.0 253.0 L910.2 254.8 L910.9 256.5 L912.1 257.9 L913.5 259.1 L915.2 259.8 L917.0 260.0 L972.5 260.0 L972.5 62.4 L990.3 260.0 L1079.7 260.0 L1097.5 62.4 L1097.5 260.0 L1153.0 260.0 L1154.8 259.8 L1156.5 259.1 L1157.9 257.9 L1159.1 256.5 L1159.8 254.8 L1160.0 253.0 L1160.0 7.0 L1159.8 5.2 L1159.1 3.5 L1157.9 2.1ZM1241.9 2.1 L1240.5 0.9 L1238.8 0.2 L1237.0 0.0 L1179.0 0.0 L1177.2 0.2 L1175.5 0.9 L1174.1 2.1 L1172.9 3.5 L1172.2 5.2 L1172.0 7.0 L1172.0 253.0 L1172.2 254.8 L1172.9 256.5 L1174.1 257.9 L1175.5 259.1 L1177.2 259.8 L1179.0 260.0 L1237.0 260.0 L1238.8 259.8 L1240.5 259.1 L1241.9 257.9 L1243.1 256.5 L1243.8 254.8 L1244.0 253.0 L1244.0 7.0 L1243.8 5.2 L1243.1 3.5ZM1442.5 0.9 L1440.8 0.2 L1439.0 0.0 L1385.2 0.0 L1385.2 208.0 L1362.6 0.0 L1263.0 0.0 L1261.2 0.2 L1259.5 0.9 L1258.1 2.1 L1256.9 3.5 L1256.2 5.2 L1256.0 7.0 L1256.0 253.0 L1256.2 254.8 L1256.9 256.5 L1258.1 257.9 L1259.5 259.1 L1261.2 259.8 L1263.0 260.0 L1316.8 260.0 L1316.8 52.0 L1339.4 260.0 L1439.0 260.0 L1440.8 259.8 L1442.5 259.1 L1443.9 257.9 L1445.1 256.5 L1445.8 254.8 L1446.0 253.0 L1446.0 7.0 L1445.8 5.2 L1445.1 3.5 L1443.9 2.1Z\"></path><rect x=\"1458.0\" y=\"202.0\" width=\"58.0\" height=\"58.0\" rx=\"7\" fill=\"#E04434\"></rect></svg>";
  var root = null, toggle = null, open = false, timer = null, tick = null;

  function icon(name, size) { return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 240 240" aria-hidden="true" style="display:block;flex:none;fill:currentColor;fill-rule:evenodd"><path d="' + ICON[name] + '"></path></svg>'; }
  function here() { return location.pathname.replace(/\/$/, '') || '/'; }
  function inside(p, page) { return page === p.href || page.indexOf(p.href + '/') === 0; }
  function seen(el) { return !!el && el.getBoundingClientRect().width > 0; }
  function list(scope, sel) { return Array.prototype.slice.call(scope.querySelectorAll(sel)).filter(seen); }
  function clock(tz) { try { return new Date().toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function clocks() { if (!root) return; root.querySelector('[data-tz="uk"]').textContent = clock('Europe/London'); root.querySelector('[data-tz="us"]').textContent = clock('America/Los_Angeles'); }

  function build() {
    var page = here(), rows = '', i, p, on;
    for (i = 0; i < PAGES.length; i++) {
      p = PAGES[i]; on = inside(p, page);
      rows += '<a class="bbn-row' + (on ? ' is-here' : '') + '" href="' + p.href + '"' + (on ? ' aria-current="page"' : '') + ' style="--i:' + i + '">' +
        '<b>0' + (i + 1) + '</b><span class="bbn-label"><span>' + p.name + '<i></i></span></span><em>' + p.note + '</em>' + icon('arrow-right', 14) + '</a>';
    }
    root = document.createElement('div'); root.className = 'bbn'; root.id = 'bbn';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Menu');
    root.innerHTML = '<div class="bbn-sheet"><div class="bbn-scroll">' +
      '<div class="bbn-top"><span class="bbn-cap"><i></i>Menu</span>' + (page === '/' ? '' : '<a class="bbn-home" href="/">Home</a>') + '</div>' +
      '<nav class="bbn-list" aria-label="Pages">' + rows + '</nav>' +
      '<div class="bbn-side">' +
        '<div class="bbn-acts">' +
          '<a class="bbn-act bbn-act-main" href="/contact">' + icon('send', 18) + '<span>Start here</span></a>' +
          '<button type="button" class="bbn-act" data-bb-book>' + icon('cup', 18) + '<span>Grab a coffee</span></button>' +
          '<button type="button" class="bbn-act" data-bb-chat>' + icon('chat', 18) + '<span>Ask Harvey</span></button>' +
          '<a class="bbn-act" href="/first-read">' + icon('target', 18) + '<span>The first read</span></a>' +
        '</div>' +
        '<div class="bbn-meta">' +
          '<div class="bbn-clock"><span>York</span><b data-tz="uk"></b></div><div class="bbn-clock"><span>Costa Mesa</span><b data-tz="us"></b></div>' +
          '<div class="bbn-reach"><a href="mailto:hello@benjaminbrown.co">hello@benjaminbrown.co</a><a href="tel:+19498670232">+1 (949) 867-0232</a></div>' +
        '</div>' +
      '</div>' +
      '<div class="bbn-word" aria-hidden="true">' + WORD + '</div>' +
    '</div></div>';
    root.addEventListener('click', function (e) {
      var t = e.target.closest('a, button'); if (!t) return;
      // a link to the page you are already on, the coffee window and the chat all leave you here: put the menu away
      if (t.tagName === 'BUTTON' || t.getAttribute('href') === here()) { if (t.tagName === 'A') e.preventDefault(); shut(true); }
    });
    document.body.appendChild(root);
  }
  function button() { return list(document, 'button[aria-label="Open menu"], button.bbn-toggle')[0] || null; }
  // the sheet starts under the header and lines up with its edges, whatever size the page has been scaled to
  function place() {
    if (!root) return;
    var h = toggle && toggle.closest('header'), r = h ? h.getBoundingClientRect() : { bottom: 68, left: 12, right: window.innerWidth - 12 };
    root.style.setProperty('--bbn-top', Math.round(Math.max(0, r.bottom)) + 'px');
    root.style.setProperty('--bbn-x', Math.round(Math.max(12, Math.min(r.left, window.innerWidth - r.right))) + 'px');
    fit();
  }
  // the names are as large as the screen allows: shrink them a step at a time until the longest fits its row and, where it
  // can, the whole menu fits without scrolling. The wordmark at the foot only appears when there is room left over for it.
  function fit() {
    var sc = root.querySelector('.bbn-scroll'), word = root.querySelector('.bbn-word'), labels = list(root, '.bbn-label'), f = 1, n = 0;
    function tight() {
      for (var i = 0; i < labels.length; i++) if (labels[i].scrollWidth > labels[i].clientWidth + 1) return true;
      return sc.scrollHeight > sc.clientHeight + 1 && f > .72;
    }
    word.style.display = 'none'; root.style.setProperty('--fit', '1');
    while (n++ < 12 && tight()) { f *= .94; root.style.setProperty('--fit', f.toFixed(3)); }
    if (window.innerHeight >= 640) { word.style.display = 'block'; if (sc.scrollHeight > sc.clientHeight + 1) word.style.display = 'none'; }
  }
  function mark(on) {
    if (!toggle) return;
    toggle.classList.add('bbn-toggle'); toggle.classList.toggle('is-open', on);
    toggle.setAttribute('aria-expanded', on ? 'true' : 'false'); toggle.setAttribute('aria-controls', 'bbn');
    toggle.setAttribute('aria-label', on ? 'Close menu' : 'Open menu');
  }
  function show(from) {
    if (!root) build();
    toggle = from || button(); if (!toggle) return;
    clearTimeout(timer); open = true; place(); clocks(); clearInterval(tick); tick = setInterval(clocks, 20000);
    root.classList.remove('is-closing'); root.classList.add('is-open'); root.querySelector('.bbn-scroll').scrollTop = 0;
    document.documentElement.classList.add('bbn-on'); document.documentElement.style.overflow = 'hidden';
    mark(true);
  }
  function shut(fast) {
    if (!root || !open) return;
    open = false; clearInterval(tick); mark(false);
    document.documentElement.classList.remove('bbn-on'); document.documentElement.style.overflow = '';
    if (fast) { root.classList.remove('is-open', 'is-closing'); return; }
    root.classList.add('is-closing'); clearTimeout(timer);
    timer = setTimeout(function () { root.classList.remove('is-open', 'is-closing'); }, 380);
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button) return;
    var t = e.target.closest ? e.target.closest('button[aria-label="Open menu"], button.bbn-toggle') : null;
    if (!t) return;
    e.preventDefault(); if (open) shut(); else show(t);
  });
  document.addEventListener('keydown', function (e) {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); shut(); if (toggle) toggle.focus({ preventScroll: true }); return; }
    var rows = list(root, '.bbn-row'), at = rows.indexOf(document.activeElement);
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && rows.length) {            // up and down walk the pages
      e.preventDefault(); rows[(at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length].focus(); return;
    }
    if (e.key !== 'Tab') return;
    // Tab goes round the header's controls and the menu, and never into the page hidden behind it
    var head = toggle && toggle.closest('header'), order = (head ? list(head, 'a[href], button') : []).concat(list(root, 'a[href], button'));
    if (!order.length) return;
    var i = order.indexOf(document.activeElement);
    e.preventDefault(); order[(i + (e.shiftKey ? -1 : 1) + order.length) % order.length].focus();
  });
  // the page swaps its phone and desktop layouts as the window changes, a moment after the resize: find the button again
  function again() {
    if (!open) return;
    var b = button();
    if (!b) { shut(true); return; }
    if (b !== toggle || !b.classList.contains('is-open')) { toggle = b; mark(true); }
    place();
  }
  window.addEventListener('resize', function () { again(); setTimeout(again, 220); setTimeout(again, 700); });
  window.BBMenu = { open: function () { show(); }, close: function () { shut(); } };
})();
