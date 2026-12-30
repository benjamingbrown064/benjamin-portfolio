/* The client area, the studio and the sign-in (docs/client-portal.md). One file, loaded from this site only: the pages'
   content policy allows no inline or outside scripts. Every action is a JSON request to /api/portal/…; the server
   checks it came from this site and asks the database, as the signed-in person, whether it is allowed.
   Text being typed is kept in this tab (sessionStorage) until it is sent, so a sign-in running out loses nothing. */
(() => {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const KEEP = 'bbp:';
  const toast = $('#ctoast'); let tt;
  const say = (t, long) => { if (!toast) return; toast.textContent = t; toast.hidden = false; clearTimeout(tt); tt = setTimeout(() => { toast.hidden = true; }, long ? 6000 : 3200); };
  const busy = (b, on) => { if (!b) return; b.disabled = !!on; on ? b.setAttribute('aria-busy', 'true') : b.removeAttribute('aria-busy'); };
  const show = (el, t, good) => { if (!el) return; el.hidden = !t; el.textContent = t || ''; el.classList.toggle('ok', !!good); };

  // ---- typed text is kept until it is sent
  const kept = k => { try { return sessionStorage.getItem(KEEP + k) || ''; } catch (e) { return ''; } };
  const keep = (k, v) => { try { v ? sessionStorage.setItem(KEEP + k, v) : sessionStorage.removeItem(KEEP + k); } catch (e) {} };
  const forget = scope => $$('[data-keep]', scope).forEach(f => keep(f.dataset.keep, ''));
  $$('[data-keep]').forEach(f => { if (!f.value) f.value = kept(f.dataset.keep); f.addEventListener('input', () => keep(f.dataset.keep, f.value)); });

  const signedOut = () => {
    $$('[data-keep]').forEach(f => keep(f.dataset.keep, f.value));
    say('You were signed out. Your text is kept on this device. Taking you to sign in…', true);
    setTimeout(() => { location.href = '/login?out=1&next=' + encodeURIComponent(location.pathname + location.search); }, 1600);
  };

  async function post(action, body) {
    let r;
    try {
      r = await fetch('/api/portal/' + action, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    } catch (e) { return { ok: false, error: 'That did not go through. Check your connection and try again.' }; }
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (r.status === 401 && j.signedOut) { signedOut(); return { ok: false, error: '', signedOut: true }; }
    return r.ok ? Object.assign({ ok: true }, j) : { ok: false, error: j.error || 'That did not work. Try again in a minute.' };
  }

  // ---- the account button
  const pop = $('#acctpop'), accts = $$('.acct');
  if (pop) {
    const set = on => { pop.hidden = !on; accts.forEach(b => b.setAttribute('aria-expanded', on)); };
    accts.forEach(b => b.addEventListener('click', e => { e.stopPropagation(); set(pop.hidden); }));
    document.addEventListener('click', e => { if (!pop.hidden && !pop.contains(e.target)) set(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) { set(false); (accts.find(b => b.offsetWidth) || accts[0]).focus(); } });
  }

  // ---- signing out (here, or everywhere)
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-signout]'); if (!b) return;
    busy(b, true); const r = await post('logout', { everywhere: b.dataset.signout === 'everywhere' });
    try { Object.keys(sessionStorage).filter(k => k.startsWith(KEEP)).forEach(k => sessionStorage.removeItem(k)); } catch (x) {}
    location.href = (r && r.next) || '/login';
  });

  // an error goes as soon as its field is changed
  document.addEventListener('input', e => { const p = e.target.closest('.f, div'); const r = p && $('[data-err]', p); if (r) r.hidden = true; });

  /* ================= sign-in ================= */
  const login = $('[data-login]');
  if (login) {
    const views = $$('.lview', login), go = id => { views.forEach(v => { v.hidden = v.id !== id; }); const h = $('#' + id + ' h2'); if (h) h.focus({ preventScroll: true }); };
    const em = $('#lm'), code = $('#lc'), next = login.dataset.next || '';
    let email = '';
    const send = async btn => {
      busy(btn, true); const r = await post('login/send', { email }); busy(btn, false);
      if (!r.ok) { show($('#mail-x'), r.error); show($('#code-x'), r.error); return false; }
      return true;
    };
    $('#mail-form').addEventListener('submit', async e => {
      e.preventDefault(); const v = em.value.trim().toLowerCase(), good = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
      $('#lm-e').hidden = good; good ? em.removeAttribute('aria-invalid') : em.setAttribute('aria-invalid', 'true'); if (!good) return em.focus();
      email = v; show($('#mail-x'), '');
      if (await send($('[type=submit]', e.target))) { go('v-code'); code.focus(); }
    });
    code.addEventListener('input', () => { code.value = code.value.replace(/\D/g, '').slice(0, 6); $('#lc-e').hidden = true; show($('#code-x'), ''); });
    $('#code-form').addEventListener('submit', async e => {
      e.preventDefault(); if (code.value.length !== 6) { $('#lc-e').hidden = false; return code.focus(); }
      const b = $('[type=submit]', e.target); busy(b, true);
      const r = await post('login/verify', { email, code: code.value, keep: $('#keep').checked, next });
      if (!r.ok) { busy(b, false); show($('#code-x'), r.error); code.select(); return; }
      go('v-in'); location.href = r.next || '/client';
    });
    $('#again').addEventListener('click', async e => { show($('#code-x'), ''); if (await send(e.target)) say('A new code is on its way. The last one no longer works.'); });
    $('#other').addEventListener('click', () => { go('v-mail'); em.focus(); });
  }

  // ---- the second step (studio)
  const mfa = $('[data-form=mfa]');
  if (mfa) {
    const c = $('input[name=code]', mfa); c.focus();
    c.addEventListener('input', () => { c.value = c.value.replace(/\D/g, '').slice(0, 6); });
    mfa.addEventListener('submit', async e => {
      e.preventDefault(); const err = $('[data-err=code]', mfa); if (c.value.length !== 6) { err.hidden = false; return c.focus(); }
      const sel = $('select[name=factor]', mfa), b = $('[type=submit]', mfa); busy(b, true);
      const r = await post('login/two-step', { factor: sel ? sel.value : mfa.dataset.factor, code: c.value, next: mfa.dataset.next });
      if (!r.ok) { busy(b, false); show($('[data-x]', mfa), r.error); c.select(); return; }
      location.href = r.next || '/studio';
    });
  }

  /* ================= shared parts ================= */

  // ---- tabs (studio client page): data-pane, kept in the address so a link can open one
  const tabs = $$('.stabs [data-pane]');
  if (tabs.length) {
    // the panes are pane-<name> and the address says #<name>, so opening a link does not jump the page past the tabs
    const open = id => { tabs.forEach(b => b.setAttribute('aria-selected', b.dataset.pane === id)); $$('.pane').forEach(p => { p.hidden = p.id !== 'pane-' + id; }); };
    tabs.forEach(b => b.addEventListener('click', () => { open(b.dataset.pane); history.replaceState(null, '', location.pathname + location.search + '#' + b.dataset.pane); }));
    const h = location.hash.slice(1); open(tabs.some(b => b.dataset.pane === h) ? h : tabs[0].dataset.pane);
  }

  // ---- progress: the three steps and the scorecard (the sample's own behaviour)
  const acc = $('#pacc');
  if (acc) {
    const cards = [...acc.children], hover = matchMedia('(hover:hover) and (min-width:821px)');
    const pick = c => cards.forEach(x => { x.classList.toggle('on', x === c); x.setAttribute('aria-expanded', x === c); });
    cards.forEach(c => { c.addEventListener('mouseenter', () => hover.matches && pick(c)); c.addEventListener('focus', () => c.matches(':focus-visible') && pick(c)); c.addEventListener('click', e => { e.preventDefault(); pick(c); }); });
  }
  const sc = $('#scd');
  if (sc) {
    const rows = $$('.r', sc);
    rows.forEach(r => r.addEventListener('click', () => rows.forEach(o => { const on = o === r && o.getAttribute('aria-expanded') !== 'true'; o.setAttribute('aria-expanded', on); document.getElementById(o.getAttribute('aria-controls')).hidden = !on; })));
  }

  // ---- files: the filter
  const grid = $('#fgrid');
  if (grid) {
    const bs = $$('.ftop .filt button'), none = $('#f-none');
    bs.forEach(b => b.addEventListener('click', () => { let n = 0; bs.forEach(x => x.setAttribute('aria-pressed', x === b)); $$('.fcard', grid).forEach(f => { f.hidden = !(b.dataset.who === 'all' || f.dataset.who === b.dataset.who); if (!f.hidden) n++; }); grid.hidden = !n; none.hidden = !!n; if (!n) none.textContent = 'Nothing filed under that yet.'; }));
  }

  // ---- sending files: the browser sends each one straight to private storage, then the server checks it
  const OK_EXT = /\.(pdf|docx|xlsx|pptx|csv|txt|png|jpe?g|webp|mp4|mov)$/i, MAX = 52428800;
  async function upload(files, where, msg) {
    files = [...files]; if (!files.length) return { sent: 0 };
    if (files.length > 5) { show(msg, 'Five at a time, please. Send the rest after these.'); return { sent: 0, stop: true }; }
    const bad = files.find(f => !OK_EXT.test(f.name)), big = files.find(f => f.size > MAX);
    if (bad) { show(msg, 'One file is not a type that can be sent here. Share a link to it in a message instead.'); return { sent: 0, stop: true }; }
    if (big) { show(msg, 'One file is over 50 MB. Share a link to it in a message instead.'); return { sent: 0, stop: true }; }
    let sent = 0, err = '';
    for (const f of files) {
      show(msg, 'Sending ' + f.name + '…', true);
      const s = await post('file/start', { client: where.client, thread: where.thread || null, name: f.name, size: f.size });
      if (!s.ok) { err = s.error; if (s.signedOut) return { sent, stop: true }; continue; }
      let put;
      try { put = await fetch(s.url, { method: 'PUT', headers: { 'Content-Type': s.mime, 'x-upsert': 'false' }, body: f }); } catch (e) { put = null; }
      if (!put || !put.ok) { err = 'A file did not arrive. Try again.'; continue; }
      const d = await post('file/finish', { id: s.id });
      if (!d.ok) { err = d.error; continue; }
      sent++;
    }
    show(msg, err || (sent === 1 ? 'Sent. It is at the top of the list.' : sent + ' files sent.'), !err);
    return { sent, err };
  }
  $$('[data-upload]').forEach(box => {
    const input = $('input[type=file]', box), msg = $('.fmsg', box) || $('#f-msg');
    const go = async fs => { if (input.disabled) return; const r = await upload(fs, { client: box.dataset.client }, msg); if (r.sent && !r.err) setTimeout(() => location.reload(), 700); else if (r.sent) setTimeout(() => location.reload(), 2500); };
    input.addEventListener('change', () => { go(input.files); input.value = ''; });
    ['dragenter', 'dragover'].forEach(v => box.addEventListener(v, e => { e.preventDefault(); box.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(v => box.addEventListener(v, e => { e.preventDefault(); box.classList.remove('over'); }));
    box.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files.length) go(e.dataTransfer.files); });
  });

  // ---- needs: tick off
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-need]'); if (!b) return;
    busy(b, true); const r = await post('need/done', { need: b.dataset.need });
    if (!r.ok) { busy(b, false); if (r.error) say(r.error); return; }
    const li = b.closest('li'), ul = li.parentNode; li.remove(); say('Done. Ben has been told.');
    const n = $$('li:not(.none)', ul).length, c = ul.closest('.cc') && $('.count', ul.closest('.cc')); if (c) c.textContent = n;
    if (!n) { const x = document.createElement('li'); x.className = 'none'; x.innerHTML = '<span class="empty">Nothing. It is all with me.</span>'; ul.append(x); }
  });

  // ---- messages
  const grow = ta => { ta.style.height = 'auto'; ta.style.height = Math.min(240, ta.scrollHeight) + 'px'; };
  $$('form.reply textarea').forEach(ta => { ta.addEventListener('input', () => grow(ta)); ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); ta.form.requestSubmit(); } }); if (ta.value) grow(ta); });
  $$('[data-form=reply]').forEach(f => f.addEventListener('submit', async e => {
    e.preventDefault(); const ta = $('textarea', f), msg = $('.fmsg', f), v = ta.value.trim(), files = $('input[type=file]', f).files;
    if (!v) return ta.focus();
    const b = $('[type=submit]', f); busy(b, true);
    const r = await post('thread/reply', { thread: f.dataset.thread, body: v });
    if (!r.ok) { busy(b, false); if (r.error) show(msg, r.error); return; }
    keep(ta.dataset.keep, ''); ta.value = '';
    if (files.length) await upload(files, { client: f.dataset.client, thread: f.dataset.thread }, msg);
    location.reload();
  }));
  $$('[data-form=thread]').forEach(f => f.addEventListener('submit', async e => {
    e.preventDefault(); const s = $('[name=subject]', f), d = $('[name=body]', f), msg = $('.fmsg', f);
    const t = $('[name=topic]:checked', f) || $('[name=topic]', f);
    const es = $('[data-err=subject]', f), ed = $('[data-err=body]', f);
    es.hidden = !!s.value.trim(); ed.hidden = !!d.value.trim(); if (!s.value.trim()) return s.focus(); if (!d.value.trim()) return d.focus();
    const b = $('[type=submit]', f); busy(b, true);
    const r = await post('thread/start', { client: f.dataset.client, topic: t.value, subject: s.value.trim(), body: d.value.trim() });
    if (!r.ok) { busy(b, false); if (r.error) show(msg, r.error); return; }
    forget(f);
    const files = $('input[type=file]', f).files; if (files.length) await upload(files, { client: f.dataset.client, thread: r.id }, msg);
    const u = new URL(location.href); u.searchParams.delete('new'); u.searchParams.set('t', r.id); location.href = u.pathname + u.search + location.hash;
  }));
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-close]'); if (!b) return;
    busy(b, true); const r = await post('thread/close', { thread: b.dataset.close }); if (r.ok) location.reload(); else { busy(b, false); if (r.error) say(r.error); }
  });
  const reading = $('[data-read]'); if (reading && reading.dataset.read) post('thread/read', { thread: reading.dataset.read });

  // ---- account: more than one company
  document.addEventListener('click', async e => { const b = e.target.closest('[data-switch]'); if (!b) return; const r = await post('client/select', { client: b.dataset.switch }); if (r.ok) location.href = '/client'; else if (r.error) say(r.error); });

  // ---- preview ("see as client"): nothing can be changed
  if (document.body.classList.contains('preview')) document.addEventListener('submit', e => { e.preventDefault(); say('This is a preview. Nothing here can be changed.'); }, true);

  /* ================= studio ================= */

  const nf = $('[data-form=new-client]');
  if (nf) nf.addEventListener('submit', async e => {
    e.preventDefault(); let first;
    $$('[required]', nf).forEach(i => { const good = i.type === 'email' ? /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(i.value.trim()) : i.value.trim(); $('[data-err=' + i.name + ']', nf).hidden = !!good; if (!good && !first) first = i; });
    if (first) return first.focus();
    const b = $('[type=submit]', nf); busy(b, true);
    const r = await post('client/new', { company: nf.company.value, contact: nf.contact.value, email: nf.email.value, area: +nf.area.value });
    if (!r.ok) { busy(b, false); show($('.fmsg', nf), r.error); return; }
    location.href = '/studio/c/' + r.id + '#project';
  });

  const one = $('#one');
  if (one) {
    const client = one.dataset.client, project = one.dataset.project, bar = $('#pub'), pubT = $('#pub-t');
    let seen = one.dataset.seen || '', timer = null, saving = null, dirty = false;
    const touched = new Set((one.dataset.drafted || '').split(',').filter(Boolean));
    const label = { update: 'the update', project: 'the project', milestones: 'the milestones', scores: 'the scores' };
    const val = id => { const e = $('#' + id); return e ? e.value.trim() : ''; };
    // only the parts that have been changed go in the draft, so publishing leaves the rest as it is
    const collect = () => {
      const d = {}, t = k => touched.has(k);
      if (t('update')) d.update = { done: val('u-done'), next: val('u-next'), risk: val('u-risk'), video_url: val('u-vid') };
      if (t('project')) d.project = { title: val('pj-t'), step: +val('pj-s') || 1, focus: val('pj-f') };
      if (t('milestones')) d.milestones = $$('.mst').flatMap(ul => $$('li', ul).map(li => ({ step: +ul.dataset.step, title: $('.nm', li).value.trim(), due: $('.dt', li).value || null, status: $('.stbtn', li).dataset.s, moved_reason: $('.why', li).hidden ? null : $('.why', li).value.trim() || null })));
      if (t('scores')) d.scores = $$('.scr').map(r => ({ area: +r.dataset.area, today: +$('output[data-k=today]', r).value, target: +$('output[data-k=target]', r).value }));
      return d;
    };
    const save = async () => {
      if (!project || !dirty) return true;
      dirty = false;
      const r = await post('draft/save', { project, data: collect(), seen });
      if (!r.ok) { dirty = true; if (r.error) say(r.error, true); return false; }
      seen = r.seen; return true;
    };
    const mark = k => {
      touched.add(k); dirty = true; bar.hidden = false;
      const now = pubT.textContent.replace(/^Not published yet: |\.$/g, '').split(', ').filter(Boolean);
      if (!now.includes(label[k])) now.push(label[k]);
      pubT.textContent = 'Not published yet: ' + now.join(', ') + '.';
      clearTimeout(timer); timer = setTimeout(() => { saving = save(); }, 700);
    };
    // the update: what the client will see, as it is typed
    const paint = () => ['done', 'next', 'risk'].forEach(k => { const p = $('#p-' + k); if (!p) return; p.textContent = val('u-' + k); p.parentNode.hidden = !val('u-' + k); });
    ['u-done', 'u-next', 'u-risk', 'u-vid'].forEach(id => { const e = $('#' + id); if (e) e.addEventListener('input', () => { paint(); mark('update'); }); }); paint();
    ['pj-t', 'pj-s', 'pj-f'].forEach(id => { const e = $('#' + id); if (e) e.addEventListener('input', () => mark('project')); });
    // milestones
    const order = { done: 'now', now: 'next', next: 'done' }, word = { done: 'Done', now: 'Now', next: 'Next' };
    const pj = $('#pane-project');
    if (pj) {
      pj.addEventListener('click', e => {
        const s = e.target.closest('.stbtn'), x = e.target.closest('[data-x]'), a = e.target.closest('[data-add]');
        if (s) { s.dataset.s = order[s.dataset.s]; s.textContent = word[s.dataset.s]; mark('milestones'); }
        if (x) { x.closest('li').remove(); mark('milestones'); }
        if (a) { const ul = $('.mst[data-step="' + a.dataset.add + '"]', pj), li = $('#mst-new').content.firstElementChild.cloneNode(true); ul.append(li); $('.nm', li).focus(); mark('milestones'); }
      });
      pj.addEventListener('input', e => { const li = e.target.closest('.mst li'); if (!li) return; if (e.target.type === 'date') $('.why', li).hidden = !(li.dataset.was && e.target.value > li.dataset.was); mark('milestones'); });
    }
    // scores
    const scp = $('#pane-scores');
    if (scp) scp.addEventListener('click', e => { const b = e.target.closest('.stepper button'); if (!b) return; const o = $('output', b.parentNode); o.value = o.textContent = Math.max(0, Math.min(10, +o.textContent + +b.dataset.step)); mark('scores'); });
    // publish: save what is typed, then one call puts all of it in front of the client
    const pub = $('#pub-go');
    if (pub) pub.addEventListener('click', async () => {
      const v = $('#u-vid'); if (v && v.value.trim() && !/^https:\/\//.test(v.value.trim())) { $('[data-err=video]').hidden = false; v.focus(); return; }
      busy(pub, true); clearTimeout(timer); if (saving) await saving; if (dirty && !(await save())) { busy(pub, false); return; }
      const r = await post('publish', { project, seen });
      if (!r.ok) { busy(pub, false); if (r.error) say(r.error, true); return; }
      say('Published. They can see it now.'); setTimeout(() => location.reload(), 900);
    });
    addEventListener('beforeunload', e => { if (dirty) { save(); e.preventDefault(); } });

    // needs from them
    const nd = $('[data-form=need-add]');
    if (nd) nd.addEventListener('submit', async e => {
      e.preventDefault(); const w = nd.what; if (!w.value.trim()) { $('[data-err=what]', nd).hidden = false; return w.focus(); }
      const r = await post('need/add', { client, project, what: w.value.trim(), due: nd.due.value || null });
      if (!r.ok) { show($('.fmsg', nd), r.error); return; } location.reload();
    });
    document.addEventListener('click', async e => { const b = e.target.closest('[data-need-rm]'); if (!b) return; const r = await post('need/remove', { need: b.dataset.needRm }); if (r.ok) location.reload(); else if (r.error) say(r.error); });

    // status
    const st = $('[data-status]');
    if (st) st.addEventListener('change', async () => { const r = await post('client/status', { client, status: st.value }); if (r.ok) { say('Saved.'); setTimeout(() => location.reload(), 600); } else if (r.error) say(r.error); });

    // private notes: saved as you type
    const pn = $('[data-notes]');
    if (pn) { let t2; pn.addEventListener('input', () => { $('#pn-s').textContent = ''; clearTimeout(t2); t2 = setTimeout(async () => { const r = await post('notes/save', { client, body: pn.value }); $('#pn-s').textContent = r.ok ? 'Saved' : ''; if (!r.ok && r.error) say(r.error); }, 800); }); }

    // people
    const inv = $('[data-form=invite]');
    if (inv) inv.addEventListener('submit', async e => {
      e.preventDefault(); const n = inv.name, m = inv.email, okN = !!n.value.trim(), okM = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m.value.trim());
      $('[data-err=name]', inv).hidden = okN; $('[data-err=email]', inv).hidden = okM; if (!okN) return n.focus(); if (!okM) return m.focus();
      const b = $('[type=submit]', inv); busy(b, true);
      const r = await post('people/invite', { client, name: n.value.trim(), email: m.value.trim(), role: inv.role.value });
      if (!r.ok) { busy(b, false); show($('.fmsg', inv), r.error); return; }
      say(r.invited ? 'Invitation sent.' : 'Added. Send the invitation once the client is live.'); setTimeout(() => location.reload(), 900);
    });
    const ppl = $('#ppl');
    if (ppl) {
      ppl.addEventListener('change', async e => { const s = e.target.closest('[data-role]'); if (!s) return; const r = await post('people/role', { member: s.dataset.role, role: s.value }); say(r.ok ? 'Saved. It applies at once.' : r.error || ''); });
      ppl.addEventListener('click', async e => {
        const s = e.target.closest('[data-invite]'), x = e.target.closest('[data-rm]');
        if (s) { busy(s, true); const r = await post('people/send', { member: s.dataset.invite }); if (r.ok) { say('Invitation sent.'); setTimeout(() => location.reload(), 900); } else { busy(s, false); if (r.error) say(r.error); } }
        if (x) { if (!x.dataset.sure) { x.dataset.sure = '1'; x.textContent = 'Remove access?'; return; } busy(x, true); const r = await post('people/remove', { member: x.dataset.rm }); if (r.ok) { say('Access removed and signed out everywhere.'); setTimeout(() => location.reload(), 900); } else { busy(x, false); if (r.error) say(r.error); } }
      });
    }
  }

  // two authenticators: removing one (only when more than two)
  document.addEventListener('click', async e => { const b = e.target.closest('[data-factor-rm]'); if (!b) return; if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Remove it?'; return; } const r = await post('factor/remove', { factor: b.dataset.factorRm }); if (r.ok) location.reload(); else if (r.error) say(r.error); });
})();
