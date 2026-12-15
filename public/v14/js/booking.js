/* The coffee booking window (from the design export's booking.js).
   Any button or link that says "grab a coffee", or anything marked data-bb-book, opens it: pick in person or a video call,
   a day, a time, then leave a name and an email. It is built outside the page's own layout, so it works the same on every page.

   Connected to the site's booking service. The times on offer for a day come from BOOKING.availability
   (/api/availability?date=YYYY-MM-DD&tz=Zone, answered from Ben's calendar in the visitor's own time zone). The booking is
   sent to BOOKING.endpoint (/api/bookings) as { date, time, timeZone, duration, format, name, email, note, page }; the
   server checks the time is still free, holds it, adds it to Ben's calendar and emails both people. Nothing is shown as
   booked that the server has not saved. */
(function () {
  'use strict';
  var BOOKING = window.BB_BOOKING || { endpoint: '/api/bookings', availability: '/api/availability', minutes: 30, email: 'hello@benjaminbrown.co', daysAhead: 42 };
  var ICON = {"close": "M180.1 208.4 L208.4 180.1 L148.3 120.0 L208.4 59.9 L180.1 31.6 L120.0 91.7 L59.9 31.6 L31.6 59.9 L91.7 120.0 L31.6 180.1 L59.9 208.4 L120.0 148.3Z", "check": "M25.0 125.0 L60.0 90.0 L100.0 130.0 L185.0 45.0 L220.0 80.0 L100.0 200.0Z", "arrow-right": "M30.0 104.0 L30.0 136.0 L125.0 136.0 L125.0 195.0 L215.0 120.0 L125.0 45.0 L125.0 104.0Z", "calendar": "M68.0 20.0 L68.0 45.0 L40.0 45.0 L37.4 45.3 L35.0 46.3 L32.9 47.9 L31.3 50.0 L30.3 52.4 L30.0 55.0 L30.0 92.0 L210.0 92.0 L210.0 55.0 L209.7 52.4 L208.7 50.0 L207.1 47.9 L205.0 46.3 L202.6 45.3 L200.0 45.0 L172.0 45.0 L172.0 20.0 L144.0 20.0 L144.0 45.0 L96.0 45.0 L96.0 20.0ZM30.0 205.0 L30.3 207.6 L31.3 210.0 L32.9 212.1 L35.0 213.7 L37.4 214.7 L40.0 215.0 L200.0 215.0 L202.6 214.7 L205.0 213.7 L207.1 212.1 L208.7 210.0 L209.7 207.6 L210.0 205.0 L210.0 108.0 L30.0 108.0ZM175.0 135.0 L175.0 180.0 L130.0 180.0 L130.0 135.0Z", "chevron-down": "M120.0 189.7 L214.8 94.8 L185.2 65.2 L120.0 130.3 L54.8 65.2 L25.2 94.8Z", "video": "M36 66 L150 66 L156 72 L156 168 L150 174 L36 174 L30 168 L30 72Z M168 106 L210 78 L210 162 L168 134Z", "cup": "M44 96 L164 96 L164 112 L196 112 L204 120 L204 160 L196 168 L162 168 L150 204 L58 204 L44 168Z M164 132 L164 148 L184 148 L184 132Z M70 36 L88 36 L88 78 L70 78Z M110 36 L128 36 L128 78 L110 78Z"}, WORD = {"d": "M159.5 0.2 L157.7 0.0 L7.0 0.0 L5.2 0.2 L3.5 0.9 L2.1 2.1 L0.9 3.5 L0.2 5.2 L0.0 7.0 L0.0 125.1 L0.0 127.1 L0.0 253.0 L0.2 254.8 L0.9 256.5 L2.1 257.9 L3.5 259.1 L5.2 259.8 L7.0 260.0 L173.0 260.0 L174.8 259.8 L176.5 259.1 L177.9 257.9 L179.1 256.5 L179.8 254.8 L180.0 253.0 L180.0 142.5 L128.2 126.1 L164.7 114.6 L164.7 7.0 L164.5 5.2 L163.8 3.5 L162.6 2.1 L161.2 0.9ZM59.4 57.0 L119.7 57.0 L119.7 69.0 L59.4 69.0ZM59.4 199.1 L59.4 187.1 L135.0 187.1 L135.0 199.1ZM338.5 0.9 L336.8 0.2 L335.0 0.0 L199.0 0.0 L197.2 0.2 L195.5 0.9 L194.1 2.1 L192.9 3.5 L192.2 5.2 L192.0 7.0 L192.0 253.0 L192.2 254.8 L192.9 256.5 L194.1 257.9 L195.5 259.1 L197.2 259.8 L199.0 260.0 L335.0 260.0 L336.8 259.8 L338.5 259.1 L339.9 257.9 L341.1 256.5 L341.8 254.8 L342.0 253.0 L342.0 188.0 L252.0 188.0 L252.0 176.0 L321.0 176.0 L321.0 84.0 L252.0 84.0 L252.0 72.0 L342.0 72.0 L342.0 7.0 L341.8 5.2 L341.1 3.5 L339.9 2.1ZM540.5 0.9 L538.8 0.2 L537.0 0.0 L483.2 0.0 L483.2 208.0 L460.6 0.0 L361.0 0.0 L359.2 0.2 L357.5 0.9 L356.1 2.1 L354.9 3.5 L354.2 5.2 L354.0 7.0 L354.0 253.0 L354.2 254.8 L354.9 256.5 L356.1 257.9 L357.5 259.1 L359.2 259.8 L361.0 260.0 L414.8 260.0 L414.8 52.0 L437.4 260.0 L537.0 260.0 L538.8 259.8 L540.5 259.1 L541.9 257.9 L543.1 256.5 L543.8 254.8 L544.0 253.0 L544.0 7.0 L543.8 5.2 L543.1 3.5 L541.9 2.1ZM692.5 0.9 L690.8 0.2 L689.0 0.0 L612.0 0.0 L612.0 171.6 L556.0 146.5 L556.0 253.0 L556.2 254.8 L556.9 256.5 L558.1 257.9 L559.5 259.1 L561.2 259.8 L563.0 260.0 L689.0 260.0 L690.8 259.8 L692.5 259.1 L693.9 257.9 L695.1 256.5 L695.8 254.8 L696.0 253.0 L696.0 7.0 L695.8 5.2 L695.1 3.5 L693.9 2.1ZM740.5 1.3 L740.1 1.9 L740.0 2.6 L708.4 256.6 L708.4 257.5 L708.7 258.3 L709.1 259.0 L709.8 259.5 L710.6 259.9 L711.4 260.0 L792.4 260.0 L803.0 156.0 L813.6 260.0 L894.6 260.0 L895.4 259.9 L896.2 259.5 L896.9 259.0 L897.3 258.3 L897.6 257.5 L897.6 256.6 L866.0 2.6 L865.9 1.9 L865.5 1.3 L865.0 0.8 L864.4 0.3 L863.8 0.1 L863.0 0.0 L743.0 0.0 L742.2 0.1 L741.6 0.3 L741.0 0.8ZM803.0 52.0 L811.6 114.4 L794.4 114.4ZM1156.5 0.9 L1154.8 0.2 L1153.0 0.0 L1052.8 0.0 L1035.0 156.0 L1017.2 0.0 L917.0 0.0 L915.2 0.2 L913.5 0.9 L912.1 2.1 L910.9 3.5 L910.2 5.2 L910.0 7.0 L910.0 253.0 L910.2 254.8 L910.9 256.5 L912.1 257.9 L913.5 259.1 L915.2 259.8 L917.0 260.0 L972.5 260.0 L972.5 62.4 L990.3 260.0 L1079.7 260.0 L1097.5 62.4 L1097.5 260.0 L1153.0 260.0 L1154.8 259.8 L1156.5 259.1 L1157.9 257.9 L1159.1 256.5 L1159.8 254.8 L1160.0 253.0 L1160.0 7.0 L1159.8 5.2 L1159.1 3.5 L1157.9 2.1ZM1241.9 2.1 L1240.5 0.9 L1238.8 0.2 L1237.0 0.0 L1179.0 0.0 L1177.2 0.2 L1175.5 0.9 L1174.1 2.1 L1172.9 3.5 L1172.2 5.2 L1172.0 7.0 L1172.0 253.0 L1172.2 254.8 L1172.9 256.5 L1174.1 257.9 L1175.5 259.1 L1177.2 259.8 L1179.0 260.0 L1237.0 260.0 L1238.8 259.8 L1240.5 259.1 L1241.9 257.9 L1243.1 256.5 L1243.8 254.8 L1244.0 253.0 L1244.0 7.0 L1243.8 5.2 L1243.1 3.5ZM1442.5 0.9 L1440.8 0.2 L1439.0 0.0 L1385.2 0.0 L1385.2 208.0 L1362.6 0.0 L1263.0 0.0 L1261.2 0.2 L1259.5 0.9 L1258.1 2.1 L1256.9 3.5 L1256.2 5.2 L1256.0 7.0 L1256.0 253.0 L1256.2 254.8 L1256.9 256.5 L1258.1 257.9 L1259.5 259.1 L1261.2 259.8 L1263.0 260.0 L1316.8 260.0 L1316.8 52.0 L1339.4 260.0 L1439.0 260.0 L1440.8 259.8 L1442.5 259.1 L1443.9 257.9 L1445.1 256.5 L1445.8 254.8 L1446.0 253.0 L1446.0 7.0 L1445.8 5.2 L1445.1 3.5 L1443.9 2.1Z", "w": 1516, "h": 260, "stop": [1458.0, 202.0, 1516.0, 260.0], "b": "M393.8 23.0 L386.5 13.5 L377.0 6.2 L365.9 1.6 L354.0 0.0 L46.0 0.0 L34.1 1.6 L23.0 6.2 L13.5 13.5 L6.2 23.0 L1.6 34.1 L0.0 46.0 L0.0 354.0 L1.6 365.9 L6.2 377.0 L13.5 386.5 L23.0 393.8 L34.1 398.4 L46.0 400.0 L354.0 400.0 L365.9 398.4 L377.0 393.8 L386.5 386.5 L393.8 377.0 L398.4 365.9 L400.0 354.0 L400.0 46.0 L398.4 34.1ZM373.3 357.7 L371.1 363.0 L367.6 367.6 L363.0 371.1 L357.7 373.3 L352.0 374.0 L48.0 374.0 L42.3 373.3 L37.0 371.1 L32.4 367.6 L28.9 363.0 L26.7 357.7 L26.0 352.0 L26.0 48.0 L26.7 42.3 L28.9 37.0 L32.4 32.4 L37.0 28.9 L42.3 26.7 L48.0 26.0 L352.0 26.0 L357.7 26.7 L363.0 28.9 L367.6 32.4 L371.1 37.0 L373.3 42.3 L374.0 48.0 L374.0 352.0ZM323.2 50.9 L321.2 49.3 L318.7 48.3 L316.2 48.0 L58.0 48.0 L55.4 48.3 L53.0 49.3 L50.9 50.9 L49.3 53.0 L48.3 55.4 L48.0 58.0 L48.0 193.4 L48.3 195.4 L48.0 197.4 L48.0 342.0 L48.3 344.6 L49.3 347.0 L50.9 349.1 L53.0 350.7 L55.4 351.7 L58.0 352.0 L342.0 352.0 L344.6 351.7 L347.0 350.7 L349.1 349.1 L350.7 347.0 L351.7 344.6 L352.0 342.0 L352.0 212.1 L264.6 195.4 L326.2 183.7 L326.2 58.0 L325.8 55.4 L324.8 53.0ZM250.2 129.2 L148.3 129.2 L148.3 114.2 L250.2 114.2ZM276.0 266.2 L276.0 281.2 L148.3 281.2 L148.3 266.2Z"};
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var root = null, lastFocus = null, s = null;

  function icon(name, size) { return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 240 240" aria-hidden="true" style="display:block;fill:currentColor;fill-rule:evenodd"><path d="' + ICON[name] + '"></path></svg>'; }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function today() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function sameDay(a, b) { return !!a && !!b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function isOpen(d) { var t = today(), gap = Math.round((d - t) / 864e5); return gap >= 1 && gap <= BOOKING.daysAhead && d.getDay() !== 0 && d.getDay() !== 6; }
  function clock(hhmm) { var p = String(hhmm).split(':'), h = +p[0], m = +p[1]; return ((h + 11) % 12 + 1) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' am' : ' pm'); }
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function zone() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } }
  // the times still free on a day, in the visitor's own time; asked once per day while the window is open
  function loadSlots(d) {
    var key = ymd(d);
    if (s.slots[key] && s.slots[key] !== 'failed') return;
    s.slots[key] = 'loading';
    fetch(BOOKING.availability + '?date=' + key + '&tz=' + encodeURIComponent(zone()))
      .then(function (r) { return r.json().then(function (j) { if (!r.ok || !j || !j.ok) throw new Error(String(r.status)); return j; }); })
      .then(function (j) { s.slots[key] = j.slots || []; })
      .catch(function () { s.slots[key] = 'failed'; })
      .then(function () { if (s.step === 'pick' && sameDay(s.day, d) && root.classList.contains('is-open')) draw(null, '.bbk-times'); });
  }
  function place() { try { var z = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; return z.split('/').pop().replace(/_/g, ' '); } catch (e) { return ''; } }
  function fresh() { var t = today(); return { step: 'pick', mode: 'video', month: new Date(t.getFullYear(), t.getMonth(), 1), day: null, time: null, name: '', email: '', note: '', bad: {}, busy: false, error: '', slots: {} }; }

  function left() {
    function mode(id, ic, title, sub) {
      return '<button type="button" class="bbk-mode" data-mode="' + id + '" aria-pressed="' + (s.mode === id) + '"><span class="bbk-ic">' + icon(ic, 22) + '</span><span><strong>' + title + '</strong><small>' + sub + '</small></span><span class="bbk-tick">' + icon('check', 18) + '</span></button>';
    }
    var where = place();
    return '<div><div class="bbk-kicker"><b>' + BOOKING.minutes + ' min</b>On me</div>' +
      '<h2 class="bbk-h" id="bbk-title">Let\'s grab<br>a coffee<i>.</i></h2>' +
      '<p class="bbk-p">Virtual or in person, whichever suits you. Pick a time that works and I will send an invite.</p>' +
      '<div class="bbk-modes" role="group" aria-label="How we meet">' + mode('person', 'cup', 'In person', 'York or Costa Mesa') + mode('video', 'video', 'Video call', 'Google Meet link') + '</div>' +
      '<div class="bbk-foot"><span>' + icon('calendar', 14) + 'Weekdays</span><span>Times in your local time' + (where ? ' (' + esc(where) + ')' : '') + '</span></div></div>';
  }
  function summary(withLink) {
    var d = s.day, isVideo = s.mode === 'video';
    return '<div class="bbk-sum"><span class="bbk-ic">' + icon(isVideo ? 'video' : 'cup', 22) + '</span><span><strong>' + DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' · ' + clock(s.time) + '</strong>' +
      '<small>' + BOOKING.minutes + ' minutes · ' + (isVideo ? 'Video call' + (withLink ? ' · link with the invite' : '') : 'In person' + (withLink ? ' · place agreed by email' : '')) + '</small></span></div>';
  }
  function pick() {
    var y = s.month.getFullYear(), m = s.month.getMonth(), t = today(), cells = '', i;
    var lead = (new Date(y, m, 1).getDay() + 6) % 7, count = new Date(y, m + 1, 0).getDate();
    var first = new Date(t.getFullYear(), t.getMonth(), 1), last = new Date(t.getFullYear(), t.getMonth() + Math.ceil(BOOKING.daysAhead / 30), 1);
    for (i = 0; i < 7; i++) cells += '<span class="bbk-dow" aria-hidden="true">' + 'MTWTFSS'[i] + '</span>';
    for (i = 0; i < lead; i++) cells += '<span></span>';
    for (i = 1; i <= count; i++) {
      var d = new Date(y, m, i), open = isOpen(d), on = sameDay(d, s.day);
      cells += '<button type="button" class="bbk-day' + (open ? ' is-open' : '') + (on ? ' is-on' : '') + (sameDay(d, t) ? ' is-today' : '') + '"' + (open ? ' data-day="' + i + '" aria-pressed="' + on + '"' : ' disabled') +
        ' aria-label="' + DAYS[d.getDay()] + ' ' + i + ' ' + MONTHS[m] + (open ? '' : ', not available') + '">' + i + '</button>';
    }
    var times;
    if (!s.day) times = '<h3>Pick a day</h3><p>Open days are shaded. Times appear here.</p>';
    else {
      var free = s.slots[ymd(s.day)];
      times = '<h3>' + DAYS[s.day.getDay()].slice(0, 3) + ' ' + s.day.getDate() + ' ' + MONTHS[s.day.getMonth()].slice(0, 3) + '</h3>';
      if (!free || free === 'loading') times += '<p>Checking the calendar…</p>';
      else if (free === 'failed') times += '<p>The times could not be loaded just now. Try again in a moment, or email <a href="mailto:' + BOOKING.email + '">' + BOOKING.email + '</a> and I will book it by hand.</p>';
      else if (!free.length) times += '<p>No times left that day. Try another day.</p>';
      else {
        times += '<div class="bbk-slots">';
        for (i = 0; i < free.length; i++) times += '<button type="button" class="bbk-slot" data-time="' + esc(free[i]) + '">' + clock(free[i]) + '</button>';
        times += '</div>';
      }
    }
    return '<div class="bbk-pick"><div><div class="bbk-month"><strong aria-live="polite">' + MONTHS[m] + ' ' + y + '</strong><span class="bbk-nav">' +
      '<button type="button" data-go="-1" aria-label="Previous month"' + (s.month <= first ? ' disabled' : '') + ' style="transform:rotate(90deg)">' + icon('chevron-down', 16) + '</button>' +
      '<button type="button" data-go="1" aria-label="Next month"' + (s.month >= last ? ' disabled' : '') + ' style="transform:rotate(-90deg)">' + icon('chevron-down', 16) + '</button></span></div>' +
      '<div class="bbk-grid">' + cells + '</div></div><div class="bbk-times" aria-live="polite">' + (s.error ? '<p class="bbk-err" role="alert">' + s.error + '</p>' : '') + times + '</div></div>';
  }
  function form() {
    function field(id, label, type, ph, extra) {
      var area = type === 'area', bad = s.bad[id];
      return '<label class="bbk-field' + (bad ? ' is-bad' : '') + '"><span>' + label + (extra || '') + '</span>' +
        (area ? '<textarea name="' + id + '" rows="2" placeholder="' + ph + '">' + esc(s[id]) + '</textarea>'
              : '<input name="' + id + '" type="' + type + '" value="' + esc(s[id]) + '" placeholder="' + ph + '" autocomplete="' + (id === 'email' ? 'email' : 'name') + '"' + (bad ? ' aria-invalid="true"' : '') + '>') +
        (bad ? '<p class="bbk-err">' + bad + '</p>' : '') + '</label>';
    }
    return '<form novalidate><button type="button" class="bbk-back" data-back="1"><span style="display:block;transform:rotate(90deg)">' + icon('chevron-down', 12) + '</span>Change time</button>' + summary(true) +
      field('name', 'Name', 'text', 'Your name') + field('email', 'Email', 'email', 'you@company.com') + field('note', 'Anything to cover?', 'area', 'A line or two is plenty', '<em>optional</em>') +
      (s.error ? '<p class="bbk-err" role="alert" style="margin-top:16px">' + s.error + '</p>' : '') +
      '<button type="submit" class="bbk-btn"' + (s.busy ? ' disabled' : '') + '>' + (s.busy ? 'Booking' : 'Book coffee') + icon('arrow-right', 14) + '</button></form>';
  }
  function done() {
    return '<div class="bbk-done"><div class="bbk-done-ic">' + icon('check', 26) + '</div><h3>You\'re booked<i>.</i></h3>' +
      '<p>Your coffee with Ben is booked. A confirmation is on its way to ' + esc(s.email) + '.</p>' + summary(false) +
      '<button type="button" class="bbk-btn" data-done="1">Done</button></div>';
  }
  function draw(focusSel, showSel) {
    var mark = '<svg width="22" height="22" viewBox="0 0 400 400" aria-hidden="true" style="fill:currentColor;fill-rule:evenodd"><path d="' + WORD.b + '"></path></svg>';
    var word = '<svg width="' + Math.round(17 * WORD.w / WORD.h) + '" height="17" viewBox="0 0 ' + WORD.w + ' ' + WORD.h + '" role="img" aria-label="Benjamin"><path fill="currentColor" fill-rule="evenodd" d="' + WORD.d + '"></path><rect x="' + WORD.stop[0] + '" y="' + WORD.stop[1] + '" width="' + (WORD.stop[2] - WORD.stop[0]) + '" height="' + (WORD.stop[3] - WORD.stop[1]) + '" rx="7" fill="var(--bbk-red)"></rect></svg>';
    root.querySelector('.bbk-panel').innerHTML = '<div class="bbk-top"><span class="bbk-brand">' + mark + word + '</span><button type="button" class="bbk-x" data-close="1" aria-label="Close">' + icon('close', 18) + '</button></div>' +
      '<div class="bbk-body">' + left() + '<div>' + (s.step === 'pick' ? pick() : s.step === 'form' ? form() : done()) + '</div></div>';
    var f = focusSel && root.querySelector(focusSel);
    if (f) f.focus({ preventScroll: true });
    // on a phone the steps sit under the introduction, so bring what just changed into view
    if (window.matchMedia && window.matchMedia('(max-width: 820px)').matches && showSel) {
      var el = root.querySelector(showSel);
      if (el) el.scrollIntoView({ block: showSel === '.bbk-times' ? 'nearest' : 'start' });
    }
  }
  function keep() {                                      // what has been typed so far, before the window is redrawn
    ['name', 'email', 'note'].forEach(function (k) { var el = root.querySelector('[name="' + k + '"]'); if (el) s[k] = el.value; });
  }
  function submit() {
    keep(); s.error = ''; s.bad = {};
    if (!s.name.trim()) s.bad.name = 'Add your name so I know who I am meeting.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email.trim())) s.bad.email = 'That email does not look right.';
    if (s.bad.name || s.bad.email) { draw(s.bad.name ? '[name="name"]' : '[name="email"]'); return; }
    s.email = s.email.trim(); s.name = s.name.trim();
    s.busy = true; draw();
    var body = { date: ymd(s.day), time: s.time, timeZone: zone(), duration: BOOKING.minutes, format: s.mode, name: s.name, email: s.email, note: s.note.trim(), page: location.href };
    fetch(BOOKING.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { r: r, j: j }; }); })
      .then(function (x) {
        s.busy = false;
        if (x.r.ok && x.j.ok !== false) { s.step = 'done'; draw('[data-done]', '.bbk-done'); return; }
        if (x.r.status === 409) { delete s.slots[ymd(s.day)]; s.step = 'pick'; s.time = null; loadSlots(s.day); }
        s.error = esc(x.j.error || 'That did not go through.') + ' Try again, or email ' + BOOKING.email + ' and I will book it by hand.';
        draw(s.step === 'pick' ? '.bbk-day.is-on' : '.bbk-btn');
      })
      .catch(function () { s.busy = false; s.error = 'That did not go through. Try again, or email ' + BOOKING.email + ' and I will book it by hand.'; draw('.bbk-btn'); });
  }
  function onClick(e) {
    var t = e.target.closest('[data-close],[data-done],[data-mode],[data-go],[data-day],[data-time],[data-back]');
    if (!t) { if (e.target.classList.contains('bbk-wrap')) close(); return; }
    var d = t.dataset;
    if (d.close || d.done) { close(); return; }
    keep();
    if (d.mode) { s.mode = d.mode; draw('[data-mode="' + d.mode + '"]'); }
    else if (d.go) { s.month = new Date(s.month.getFullYear(), s.month.getMonth() + Number(d.go), 1); draw('[data-go="' + d.go + '"]:not(:disabled)'); }
    else if (d.day) { s.day = new Date(s.month.getFullYear(), s.month.getMonth(), Number(d.day)); s.error = ''; loadSlots(s.day); draw('.bbk-slot', '.bbk-times'); }
    else if (d.time) { s.time = d.time; s.step = 'form'; draw('[name="name"]', '.bbk-back'); }
    else if (d.back) { s.step = 'pick'; s.error = ''; s.bad = {}; draw('.bbk-day.is-on', '.bbk-month'); }
  }
  function onKey(e) {
    if (e.key === 'Escape') { close(); return; }
    if (e.key !== 'Tab') return;
    var f = root.querySelectorAll('button:not(:disabled), input, textarea'), first = f[0], last = f[f.length - 1];     // keep the Tab key inside the window
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function build() {
    root = document.createElement('div'); root.className = 'bbk';
    root.innerHTML = '<div class="bbk-shade"></div><div class="bbk-wrap"><div class="bbk-panel" role="dialog" aria-modal="true" aria-labelledby="bbk-title" tabindex="-1"></div></div>';
    root.addEventListener('click', onClick);
    root.addEventListener('submit', function (e) { e.preventDefault(); submit(); });
    root.addEventListener('keydown', onKey);
    document.body.appendChild(root);
  }
  function open(from) {
    if (!root) build();
    // follow the page's light or dark theme: its colours live on the layout root, which this window sits outside
    var page = document.documentElement;
    if (page) { var cs = getComputedStyle(page); ['--pg', '--ink', '--mute', '--line', '--pnl', '--bb-signal'].forEach(function (v) { var val = cs.getPropertyValue(v); if (val) root.style.setProperty(v, val.trim()); }); }
    lastFocus = from || document.activeElement; s = fresh();
    root.classList.add('is-open'); document.documentElement.style.overflow = 'hidden';
    draw(); root.querySelector('.bbk-wrap').scrollTop = 0; root.querySelector('.bbk-panel').focus({ preventScroll: true });
  }
  function close() {
    if (!root) return;
    root.classList.remove('is-open'); document.documentElement.style.overflow = '';
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (e) {} }
  }
  // every "grab a coffee" button or link on the site, and anything marked data-bb-book, opens the window instead of leaving the page
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var el = e.target.closest ? e.target.closest('a, button, [data-bb-book]') : null;
    if (!el || (root && root.contains(el))) return;
    var label = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!(el.hasAttribute('data-bb-book') || (label.length < 40 && /grab a coffee/i.test(label)))) return;
    e.preventDefault(); open(el);
  }, true);
  window.BBBooking = { open: open, close: close };
})();
