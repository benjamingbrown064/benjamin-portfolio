/* The client area. Nothing here talks to a server: every action shows its state and stops.
   Where a real call belongs there is a comment that says so. */
(() => {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = t => String(t).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

  // ---- the account button: name, back to the website, sign out
  const pop = $('#acctpop'), accts = $$('.acct');
  if (pop) {
    const set = on => { pop.hidden = !on; accts.forEach(b => b.setAttribute('aria-expanded', on)); };
    accts.forEach(b => b.addEventListener('click', e => { e.stopPropagation(); set(pop.hidden); }));
    document.addEventListener('click', e => { if (!pop.hidden && !pop.contains(e.target)) set(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) { set(false); (accts.find(b => b.offsetWidth) || accts[0]).focus(); } });
  }

  // ---- actions that are not wired up in the prototype say so, briefly (downloads, paying an invoice)
  const toast = $('#ctoast'); let tt;
  const say = t => { if (!toast) return; toast.textContent = t; toast.hidden = false; clearTimeout(tt); tt = setTimeout(() => { toast.hidden = true; }, 2600); };
  document.addEventListener('click', e => { const b = e.target.closest('[data-off]'); if (b) { e.preventDefault(); say('Not connected in this prototype.'); } });

  // ---- Files: the filter, and sending a file (the same limits and words as the contact form)
  const grid = $('#fgrid');
  if (grid) {
    const bs = $$('.ftop .filt button'), none = $('#f-none'); let who = 'all';
    const count = () => { const c = {all: 0, ben: 0, you: 0}; $$('.fcard', grid).forEach(f => { c.all++; c[f.dataset.who]++; }); Object.keys(c).forEach(k => { $('#n-' + k).textContent = c[k]; }); };
    const filter = w => { who = w; let n = 0; bs.forEach(b => b.setAttribute('aria-pressed', b.dataset.who === w)); $$('.fcard', grid).forEach(f => { f.hidden = !(w === 'all' || f.dataset.who === w); if (!f.hidden) n++; }); grid.hidden = !n; none.hidden = !!n; };
    bs.forEach(b => b.addEventListener('click', () => filter(b.dataset.who)));
    const drop = $('#drop'), input = $('#f-in'), msg = $('#f-msg'), BAD = /\.(exe|bat|cmd|com|scr|msi|dmg|app|sh|js|jar|vbs|ps1)$/i;
    const size = n => n >= 1048576 ? (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
    const add = files => {
      let note = ''; const ok = [];
      [...files].forEach(f => {
        if (ok.length >= 5) note = 'That\'s the five. Email anything else after I reply.';
        else if (f.size > 25 * 1048576) note = 'One file is over 25 MB. Share a link to it in your message instead.';
        else if (BAD.test(f.name)) note = 'One file is not a type that can be sent here. Share a link to it in your message instead.';
        else ok.push(f);
      });
      ok.forEach(f => {            // the real upload goes here
        const dot = f.name.lastIndexOf('.'), name = dot > 0 ? f.name.slice(0, dot) : f.name, type = (dot > 0 ? f.name.slice(dot + 1) : 'FILE').toUpperCase().slice(0, 4);
        const li = document.createElement('li'); li.className = 'fcard new'; li.dataset.who = 'you';
        const kind = /^(CSV|XLS|XLSX|TSV)$/.test(type) ? 'sheet' : /^(PNG|JPG|JPEG|GIF|WEBP|SVG|HEIC)$/.test(type) ? 'img' : 'doc';
        li.innerHTML = '<span class="ft big ' + kind + '"><u></u><em>' + esc(type) + '</em></span><span class="fn"><b>' + esc(name) + '</b><small>From you · Just now</small></span><span class="fm"><span>' + size(f.size) + '</span><button class="dl" type="button" data-off aria-label="Download ' + esc(name) + '"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v12M6 11l6 6 6-6M5 20h14"/></svg></button></span>';
        grid.prepend(li);
      });
      msg.hidden = !(note || ok.length); msg.className = 'fmsg' + (note ? '' : ' ok');
      msg.textContent = note || (ok.length === 1 ? 'Sent. It is at the top of the list.' : ok.length + ' files sent. They are at the top of the list.');
      count(); filter(ok.length && who === 'ben' ? 'all' : who);
    };
    input.addEventListener('change', () => { add(input.files); input.value = ''; });
    ['dragenter', 'dragover'].forEach(v => drop.addEventListener(v, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(v => drop.addEventListener(v, e => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files.length) add(e.dataTransfer.files); });
  }

  // ---- Support: the list, a request and its replies, and a new request
  const sup = $('#sup');
  if (sup) {
    const list = $('#tks'), view = $('#tview'), form = $('#new'), small = matchMedia('(max-width:860px)');
    const chip = (cls, t) => '<span class="st ' + cls + '">' + t + '</span>';
    const now = () => 'Today, ' + new Date().toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'});
    const bubble = (who, text) => { const d = document.createElement('div'); d.className = 'msg ' + who;
      d.innerHTML = (who === 'you' ? '<span class="av me">S</span>' : '') + '<div class="bub"><p class="mh"><b>' + (who === 'you' ? 'Sam' : 'Ben') + '</b><time>' + now() + '</time></p><p>' + esc(text).replace(/\n/g, '<br>') + '</p></div>'; return d; };
    const show = (id, read) => {
      $$('.thread', view).forEach(t => { t.hidden = t.id !== id; }); form.hidden = id !== 'new';
      $$('.tk', list).forEach(b => b.setAttribute('aria-pressed', b.dataset.t === id));
      sup.classList.toggle('reading', !!read);
      if (read) { const h = $('h2', document.getElementById(id)); if (h) { h.tabIndex = -1; h.focus({preventScroll: true}); } if (small.matches) scrollTo({top: sup.getBoundingClientRect().top + scrollY - 96}); }
    };
    list.addEventListener('click', e => { const b = e.target.closest('.tk'); if (b) show(b.dataset.t, true); });
    $('#new-btn').addEventListener('click', () => show('new', true));
    view.addEventListener('click', e => { if (e.target.closest('[data-back]')) { const on = $('.tk[aria-pressed=true]', list) || $('.tk', list); show(form.hidden ? on.dataset.t : $('.tk', list).dataset.t, false); } });
    const wire = t => { const f = $('.reply', t); if (!f) return; const ta = $('textarea', f);
      const send = () => { const v = ta.value.trim(); if (!v) return ta.focus(); $('.msgs', t).append(bubble('you', v)); ta.value = ''; ta.style.height = '';      // the real send goes here
        const row = $('.tk[data-t="' + t.id + '"]', list); $('small', row).textContent = t.id + ' · ' + now(); $('.st', row).outerHTML = chip('open', 'Open'); const hs = $('header .st', t); if (hs) hs.outerHTML = chip('open', 'Open'); };
      f.addEventListener('submit', e => { e.preventDefault(); send(); });
      ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } });
      ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight) + 'px'; }); };
    $$('.thread', view).forEach(wire);
    form.addEventListener('submit', e => { e.preventDefault(); const s = $('#nq-s'), d = $('#nq-d'), bad = !s.value.trim();
      $('#nq-se').hidden = !bad; bad ? s.setAttribute('aria-invalid', 'true') : s.removeAttribute('aria-invalid'); if (bad) return s.focus();
      const ref = 'BB-' + (1207 + Math.floor(Math.random() * 700)), kind = $('input[name=kind]:checked', form).value, subject = s.value.trim();      // the real send goes here, and returns the reference
      const li = document.createElement('li'); li.innerHTML = '<button type="button" class="tk" data-t="' + ref + '" aria-pressed="false"><span class="tn"><b>' + esc(subject) + '</b><small>' + ref + ' · ' + now() + '</small></span>' + chip('open', 'Open') + '</button>'; list.prepend(li);
      const t = document.createElement('article'); t.className = 'thread'; t.id = ref; t.hidden = true;
      t.innerHTML = '<header><button type="button" class="tbtn back" data-back>← All requests</button><div><p class="eyebrow">' + ref + ' · ' + esc(kind) + '</p><h2>' + esc(subject.replace(/[.?!]+$/, '')) + '<i>.</i></h2></div>' + chip('open', 'Open') + '</header><div class="msgs"></div>' +
        '<form class="reply" novalidate><label class="sr" for="r-' + ref + '">Your reply</label><textarea id="r-' + ref + '" rows="2" placeholder="Write a reply"></textarea><button class="bbtn pri sm" type="submit">Send <span aria-hidden="true">→</span></button></form>';
      $('.msgs', t).append(bubble('you', d.value.trim() || subject));
      const sys = document.createElement('div'); sys.className = 'msg sys'; sys.innerHTML = '<p>Thanks, Sam. It\'s with me. A reply within one working day, from a person.</p>'; $('.msgs', t).append(sys);
      view.insertBefore(t, form); wire(t); form.reset(); show(ref, true); });
    $('#nq-s').addEventListener('input', () => { $('#nq-se').hidden = true; $('#nq-s').removeAttribute('aria-invalid'); });
    // a link from elsewhere can open a request (client-support.html#BB-1206) or the new-request form (#new)
    const byHash = () => { const h = decodeURIComponent(location.hash.slice(1)), el = h && document.getElementById(h); if (el && (h === 'new' || el.classList.contains('thread'))) show(h, true); };
    byHash(); addEventListener('hashchange', byHash);
  }
})();
