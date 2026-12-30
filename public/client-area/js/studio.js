/* The studio prototype. Nothing talks to a server. What you publish is kept in this browser only, so "See as client" can show it. */
(() => {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const store = { get: k => { try { return JSON.parse(localStorage.getItem('bb-st-' + k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem('bb-st-' + k, JSON.stringify(v)); } catch (e) {} } };
  const toast = $('#ctoast'); let tt;
  const say = t => { toast.textContent = t; toast.hidden = false; clearTimeout(tt); tt = setTimeout(() => { toast.hidden = true; }, 3200); };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const day = v => v ? new Date(v + 'T12:00:00').toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}) : 'No date';

  // ---- client's overview: show what was last published
  if ($('#cl-needs')) {
    const u = store.get('update'), n = store.get('needs');
    if (u) { ['done', 'next', 'risk'].forEach(k => { $('#cu-' + k).textContent = u[k]; $('#cu-' + k).parentNode.hidden = !u[k]; }); }
    if (n) { const ul = $('#cl-needs'); ul.textContent = ''; n.forEach(x => ul.append(row(x))); }
    const tally = () => { const c = $$('#cl-needs li:not(.none)').length; $('#cl-n').textContent = c; if (!c && !$('#cl-needs .none')) { const li = el('li', 'none'); li.append(el('span', 'empty', 'Nothing. It is all with me.')); $('#cl-needs').append(li); } };
    function row(x) { const li = el('li'), d = el('div'), b = el('button', 'bbtn sm', 'Mark as done'); b.type = 'button'; d.append(el('b', '', x.what), el('small', '', 'By ' + day(x.by))); li.append(d, b); return li; }
    $('#cl-needs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { b.closest('li').remove(); tally(); say('Done. (Prototype: nothing is sent.)'); } });
    tally();
  }

  // ---- code sign-in
  const cf = $('#code-form');
  if (cf) {
    $('#mail-form').addEventListener('submit', e => { e.preventDefault(); const m = $('#lm'), ok = /^\S+@\S+\.\S{2,}$/.test(m.value.trim()); $('#lm-e').hidden = ok; if (!ok) return m.focus(); $('#v-mail').hidden = true; $('#v-code').hidden = false; $('#lc').focus(); });
    $('#lc').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); $('#lc-e').hidden = true; });
    cf.addEventListener('submit', e => { e.preventDefault(); if ($('#lc').value.length !== 6) { $('#lc-e').hidden = false; return $('#lc').focus(); } location.href = '/client'; });
    $('#again').addEventListener('click', () => say('A new code is on its way.'));
    $('#other').addEventListener('click', () => { $('#v-code').hidden = true; $('#v-mail').hidden = false; $('#lm').focus(); });
  }

  // an error goes as soon as the field is changed
  document.addEventListener("input", e => { const p = e.target.closest(".f"), r = p && $(".err", p); if (r) r.hidden = true; });

  // ---- new client
  const nf = $('#new-client');
  if (nf) nf.addEventListener('submit', e => { e.preventDefault(); let first; $$('[required]', nf).forEach(i => { const ok = i.type === 'email' ? /^\S+@\S+\.\S{2,}$/.test(i.value.trim()) : i.value.trim(); $('#' + i.id + '-e').hidden = !!ok; if (!ok && !first) first = i; }); if (first) return first.focus(); nf.hidden = true; $('#made').hidden = false; $('#made-n').textContent = $('#nc-c').value.trim(); $('#made h2').focus(); });

  // ---- one client
  const root = $('#one'); if (!root) return;
  const tabs = $$('.stabs button'), changes = new Set(), bar = $('#pub');
  const open = id => { tabs.forEach(b => b.setAttribute('aria-selected', b.dataset.pane === id)); $$('.pane').forEach(p => { p.hidden = p.id !== id; }); };
  tabs.forEach(b => b.addEventListener('click', () => { open(b.dataset.pane); history.replaceState(null, '', '#' + b.dataset.pane); }));
  const h = location.hash.slice(1); if (tabs.some(b => b.dataset.pane === h)) open(h);
  const mark = k => { changes.add(k); bar.hidden = false; $('#pub-t').textContent = 'Not published yet: ' + [...changes].join(', ') + '.'; };

  // the update: typing shows in the client's card at once
  const keys = ['done', 'next', 'risk'];
  const saved = store.get('update'); if (saved) keys.forEach(k => { $('#u-' + k).value = saved[k]; });
  const paint = () => keys.forEach(k => { const v = $('#u-' + k).value.trim(); $('#p-' + k).textContent = v; $('#p-' + k).parentNode.hidden = !v; });
  keys.forEach(k => $('#u-' + k).addEventListener('input', () => { paint(); mark('update'); })); paint();
  if (!saved) mark('update');

  // milestones
  const order = {done: 'now', now: 'next', next: 'done'}, word = {done: 'Done', now: 'Now', next: 'Next'};
  const wire = li => { const d = $('input[type=date]', li); li.dataset.was = d.value; };
  $$('.mst li').forEach(wire);
  $('#project').addEventListener('click', e => { const s = e.target.closest('.stbtn'), x = e.target.closest('[data-x]'), a = e.target.closest('[data-add]');
    if (s) { s.dataset.s = order[s.dataset.s]; s.textContent = word[s.dataset.s]; mark('project'); }
    if (x) { x.closest('li').remove(); mark('project'); }
    if (a) { const ul = a.previousElementSibling, li = $('.mst li').cloneNode(true); $('.nm', li).value = ''; $('input[type=date]', li).value = ''; const b = $('.stbtn', li); b.dataset.s = 'next'; b.textContent = 'Next'; $('.why', li).hidden = true; $('.why', li).value = ''; ul.append(li); wire(li); $('.nm', li).focus(); mark('project'); } });
  $('#project').addEventListener('input', e => { const li = e.target.closest('.mst li'); if (!li) return; if (e.target.type === 'date') $('.why', li).hidden = !(li.dataset.was && e.target.value > li.dataset.was); mark('project'); });

  // scores
  $('#scores').addEventListener('click', e => { const b = e.target.closest('.stepper button'); if (!b) return; const o = $('output', b.parentNode); o.value = Math.max(0, Math.min(10, +o.value + +b.dataset.d)); mark('scores'); });

  // needs from them
  const needs = store.get('needs') || [{what: 'Confirm the go-live date of 12 January', by: '2027-01-06'}, {what: 'Send the names of the four people joining the training', by: '2027-01-08'}];
  const list = () => { const ul = $('#need-l'); ul.textContent = ''; needs.forEach((n, i) => { const li = el('li'), d = el('div'), b = el('button', 'bbtn sm', 'Remove'); b.type = 'button'; b.addEventListener('click', () => { needs.splice(i, 1); list(); mark('needs'); }); d.append(el('b', '', n.what), el('small', '', 'By ' + day(n.by))); li.append(d, b); ul.append(li); }); if (!needs.length) { const li = el('li'); li.append(el('span', 'empty', 'Nothing is waiting on them.')); ul.append(li); } $('#need-n').textContent = needs.length; };
  list();
  $('#need-f').addEventListener('submit', e => { e.preventDefault(); const w = $('#nd-w'), v = w.value.trim(); $('#nd-e').hidden = !!v; if (!v) return w.focus(); needs.push({what: v, by: $('#nd-d').value}); e.target.reset(); list(); mark('needs'); });

  // files
  $('#s-file').addEventListener('change', e => { [...e.target.files].forEach(f => { const li = el('li'), t = el('span', 'ft', (f.name.split('.').pop() || 'FILE').toUpperCase().slice(0, 4)), n = el('span', 'fn'); n.append(el('b', '', f.name), el('small', '', 'Draft · not visible yet')); li.append(t, n); $('#s-files').prepend(li); }); if (e.target.files.length) mark('files'); e.target.value = ''; });

  // people
  $('#inv').addEventListener('submit', e => { e.preventDefault(); const m = $('#iv-m'), ok = /^\S+@\S+\.\S{2,}$/.test(m.value.trim()); $('#iv-e').hidden = ok; if (!ok) return m.focus(); const li = el('li'), d = el('div'); d.append(el('b', '', $('#iv-n').value.trim() || m.value.trim()), el('small', '', m.value.trim())); li.append(d, el('span', 'st wait', 'Invited')); $('#ppl').append(li); e.target.reset(); say('Invitation sent. (Prototype: no email goes out.)'); });
  $('#ppl').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (!b) return; if (b.dataset.sure) { b.closest('li').remove(); say('Access removed and signed out everywhere.'); } else { b.dataset.sure = 1; b.textContent = 'Remove access?'; } });

  const keep = () => { store.set('update', Object.fromEntries(keys.map(k => [k, $('#u-' + k).value.trim()]))); store.set('needs', needs); };
  $('#pub-go').addEventListener('click', () => { keep(); $$('#s-files small').forEach(s => { if (s.textContent.startsWith('Draft')) s.textContent = 'From you · Just now'; }); $$('.mst li').forEach(wire); changes.clear(); bar.hidden = true; $('#lastpub').textContent = 'Last published just now'; say('Published. Sam can see it now.'); });
  $('#reset').addEventListener('click', () => { ['update', 'needs'].forEach(k => localStorage.removeItem('bb-st-' + k)); location.reload(); });
})();
