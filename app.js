/* Evolve Every Day: Kat's private tracker. Data lives only on this phone (localStorage).
   To change the habits, edit the HABITS list below. */

var HABITS = [
  { id: 'gym',     name: 'Gym',             full: 'Gym session', small: '20 sit-ups + 20 push-ups', measure: { unit: 'min', label: 'minutes at the gym' } },
  { id: 'run',     name: 'Run',             full: 'Run', measure: { unit: 'km', label: 'kilometres' } },
  { id: 'ice',     name: 'Ice bath',        full: 'Ice bath' },
  { id: 'sauna',   name: 'Sauna',           full: 'Sauna' },
  { id: 'sugar',   name: 'No sugar',        full: 'No sugar today' },
  { id: 'water',   name: 'Water',           full: 'Goal 3 litres (2 litres counts)', measure: { unit: 'L', label: 'litres today', goal: 3, min: 2 } },
  { id: 'vib',     name: 'Vibration plate', full: 'Vibration plate' },
  { id: 'stretch', name: 'Stretching',      full: 'At least 10 minutes (more is great)', small: '2 minutes', fullMin: 10, smallMin: 2, measure: { unit: 'min', label: 'minutes stretched', goal: 10, min: 2 } },
  { id: 'present', name: 'Be present',      full: 'At least 10 minutes: meditation, breathwork, or dance to a fun song', fullMin: 10, measure: { unit: 'min', label: 'minutes present', goal: 10, min: 10 } },
  { id: 'journal', name: 'Journal',         full: 'Journal' },
  { id: 'poi',     name: 'Poi practice',    full: 'At least 18 minutes', fullMin: 18, measure: { unit: 'min', label: 'minutes of poi', goal: 18, min: 18 } }
];

var STORE_KEY = 'evolve.v1';

/* ---------- pure logic (tested in test.html) ---------- */

function pad(n) { return (n < 10 ? '0' : '') + n; }

function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

function parseKey(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }

function addDays(k, n) { var d = parseKey(k); d.setDate(d.getDate() + n); return dateKey(d); }

// Consecutive days done (full or smaller). If today isn't done yet the streak
// still stands from yesterday, so it only breaks once a whole day is missed.
function streak(data, id, todayKey) {
  var k = todayKey;
  if (!(data[k] && data[k][id])) k = addDays(k, -1);
  var n = 0;
  while (data[k] && data[k][id]) { n++; k = addDays(k, -1); }
  return n;
}

function monthStats(data, id, monthPrefix) {
  var h = HABITS.filter(function (x) { return x.id === id; })[0];
  var days = 0, full = 0, small = 0, minutes = 0, measure = 0;
  Object.keys(data).forEach(function (k) {
    if (k.indexOf(monthPrefix) !== 0) return;
    if (data[k].m && data[k].m[id]) measure += data[k].m[id];
    var s = data[k][id];
    if (!s) return;
    days++;
    var mv = (data[k].m && data[k].m[id]) || 0;   // minutes she typed beat the fixed minimum
    if (s === 'full') { full++; minutes += h.fullMin ? (mv || h.fullMin) : 0; }
    else { small++; minutes += h.smallMin || h.fullMin ? (mv || h.smallMin || 0) : 0; }
  });
  return { days: days, full: full, small: small, minutes: minutes, measure: measure };
}

// A number Kat types in (minutes at the gym, kilometres run). Stored per day under "m".
function setMeasure(data, k, id, val) {
  val = parseFloat(val);
  if (!(val > 0)) {
    if (data[k] && data[k].m) { delete data[k].m[id]; if (Object.keys(data[k].m).length === 0) delete data[k].m; }
    if (data[k] && Object.keys(data[k]).length === 0) delete data[k];
    return data;
  }
  if (!data[k]) data[k] = {};
  if (!data[k].m) data[k].m = {};
  data[k].m[id] = Math.round(val * 100) / 100;
  return data;
}

function getMeasure(data, k, id) { return (data[k] && data[k].m && data[k].m[id]) || 0; }

function fmtMeasure(h, v) {
  if (!v) return '';
  if (h.measure.unit === 'km') return (Math.round(v * 10) / 10) + ' km';
  if (h.measure.unit === 'L') return (Math.round(v * 10) / 10) + ' L';
  return fmtMinutes(v);
}

// Save a typed number and update the tick to match. Returns true if this newly ticked the habit.
// Habits with a goal (water): at or above the goal = done, at or above the minimum = done (smaller),
// below the minimum = saved but not ticked. Other habits (gym minutes, run km): any number ticks it.
function applyMeasure(data, k, h, val) {
  setMeasure(data, k, h.id, val);
  var v = getMeasure(data, k, h.id);
  var before = !!(data[k] && data[k][h.id]);
  if (h.measure.goal) {
    var want = v >= h.measure.goal ? 'full' : (v >= h.measure.min ? 'small' : null);
    if (want) { if (!data[k]) data[k] = {}; data[k][h.id] = want; }
    else if (data[k]) { delete data[k][h.id]; if (Object.keys(data[k]).length === 0) delete data[k]; }
    return !!want && !before;
  }
  if (v > 0 && !before) { if (!data[k]) data[k] = {}; data[k][h.id] = 'full'; return true; }
  return false;
}

// What the month table shows in the "Total" column for a habit.
function monthCell(h, m) {
  if (h.measure && !h.fullMin) return fmtMeasure(h, m.measure);
  return fmtMinutes(m.minutes);
}

// Level: goes up by one for every TICKS_PER_LEVEL ticks you ever make (full or smaller, any habit).
// It only counts up, so a missed day never takes a level away.
var TICKS_PER_LEVEL = 10;

function totalTicks(data) {
  var n = 0;
  Object.keys(data).forEach(function (k) {
    HABITS.forEach(function (h) { if (data[k] && data[k][h.id]) n++; });
  });
  return n;
}

function levelInfo(data) {
  var n = totalTicks(data);
  return { level: 1 + Math.floor(n / TICKS_PER_LEVEL), toNext: TICKS_PER_LEVEL - (n % TICKS_PER_LEVEL), into: n % TICKS_PER_LEVEL, ticks: n };
}

function doneCount(data, k) {
  var day = data[k] || {};
  return HABITS.filter(function (h) { return day[h.id]; }).length;
}

// Tap logic: tapping the state that's already set clears it.
function setStatus(data, k, id, status) {
  if (!data[k]) data[k] = {};
  if (data[k][id] === status) delete data[k][id]; else data[k][id] = status;
  if (Object.keys(data[k]).length === 0) delete data[k];
  return data;
}

function fmtMinutes(m) {
  if (!m) return '';
  var h = Math.floor(m / 60), r = m % 60;
  return h ? h + ' h ' + r + ' min' : r + ' min';
}

/* ---------- celebrations (balloons, high five, fireworks) ---------- */

var lastCelebration = '';
var CHEERS = ['High five!', 'Yes!', 'You did it.', 'That counts.', 'Well done.', 'Look at you.', 'One more step.'];

function celebrate(x, y, shout) {
  var kinds = ['balloons', 'highfive', 'fireworks'].filter(function (k) { return k !== lastCelebration; });
  var kind = kinds[Math.floor(Math.random() * kinds.length)];
  lastCelebration = kind;
  var cheer = CHEERS[Math.floor(Math.random() * CHEERS.length)];

  var layer = document.createElement('div');
  layer.className = 'fx';
  var cap = document.createElement('div');
  cap.className = 'cheer';
  cap.textContent = shout || (kind === 'highfive' ? 'High five!' : cheer);
  layer.appendChild(cap);
  document.body.appendChild(layer);
  var life = 3600;

  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calm) { cap.className = 'cheer still'; life = 1600; }
  else if (kind === 'balloons') {
    var colours = ['#C9A36C', '#2F7C78', '#EDE7DD', '#E3C89B', '#4FA39D'];
    for (var i = 0; i < 16; i++) {
      var b = document.createElement('div');
      var size = 38 + Math.random() * 30;
      b.className = 'balloon';
      b.style.width = size + 'px';
      b.style.height = size * 1.2 + 'px';
      b.style.left = (4 + Math.random() * 88) + '%';
      b.style.background = colours[i % colours.length];
      b.style.setProperty('--d', (2.4 + Math.random() * 1.3) + 's');
      b.style.setProperty('--dx', (Math.random() * 90 - 45) + 'px');
      b.style.animationDelay = (Math.random() * 0.5) + 's';
      layer.appendChild(b);
    }
  } else if (kind === 'highfive') {
    var h = document.createElement('div');
    h.className = 'five';
    h.textContent = '🙌';
    layer.appendChild(h);
  } else {
    var cv = document.createElement('canvas');
    cv.width = window.innerWidth; cv.height = window.innerHeight;
    cv.className = 'fw';
    layer.appendChild(cv);
    var ctx = cv.getContext('2d');
    var parts = [];
    var cols = ['#C9A36C', '#E3C89B', '#EDE7DD', '#4FA39D', '#F5F3F1'];
    var burst = function (bx, by) {
      for (var p = 0; p < 46; p++) {
        var a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 4.2;
        parts.push({ x: bx, y: by, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, c: cols[Math.floor(Math.random() * cols.length)] });
      }
    };
    var ox = x || cv.width / 2, oy = y || cv.height / 2;
    burst(ox, oy);
    setTimeout(function () { burst(cv.width * (0.2 + Math.random() * 0.6), cv.height * (0.15 + Math.random() * 0.3)); }, 350);
    setTimeout(function () { burst(cv.width * (0.2 + Math.random() * 0.6), cv.height * (0.15 + Math.random() * 0.3)); }, 700);
    var tick = function () {
      ctx.clearRect(0, 0, cv.width, cv.height);
      parts = parts.filter(function (q) { return q.life > 0.02; });
      parts.forEach(function (q) {
        q.x += q.vx; q.y += q.vy; q.vy += 0.06; q.vx *= 0.99; q.life *= 0.975;
        ctx.globalAlpha = q.life; ctx.fillStyle = q.c;
        ctx.beginPath(); ctx.arc(q.x, q.y, 2.4, 0, Math.PI * 2); ctx.fill();
      });
      if (layer.parentNode) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  setTimeout(function () { if (layer.parentNode) layer.parentNode.removeChild(layer); }, life);
}

/* ---------- storage ---------- */

function load() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { return {}; }
}
function save(data) { localStorage.setItem(STORE_KEY, JSON.stringify(data)); }

/* ---------- screen ---------- */

if (typeof document !== 'undefined' && document.getElementById('habits')) {
  var data = load();
  var today = dateKey(new Date());
  var viewing = today;
  var calKey = today.slice(0, 7);     // month shown in the calendar
  var calScroll = true;               // scroll the calendar to today after the next draw

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  var el = function (id) { return document.getElementById(id); };

  var syncMonth = function () { if (viewing.slice(0, 7) !== calKey) { calKey = viewing.slice(0, 7); calScroll = true; } };

  var render = function () {
    var d = parseKey(viewing);
    el('dateLabel').textContent = (viewing === today ? 'Today, ' : '') + DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
    el('next').disabled = viewing >= today;
    var n = doneCount(data, viewing);
    el('progress').textContent = n + ' of ' + HABITS.length + ' done';
    el('bar').style.width = (n / HABITS.length * 100) + '%';
    var lv = levelInfo(data);
    el('levelNum').textContent = 'Level ' + lv.level;
    el('levelNext').textContent = lv.toNext + (lv.toNext === 1 ? ' tick' : ' ticks') + ' to level ' + (lv.level + 1);
    el('levelBar').style.width = (lv.into / TICKS_PER_LEVEL * 100) + '%';
    el('note').textContent = n === 0 ? 'Something small counts. The smaller version counts.' : (n === HABITS.length ? 'Every one. Rest well.' : 'You did something. That is the whole point.');

    var list = el('habits');
    list.innerHTML = '';
    HABITS.forEach(function (h) {
      var status = (data[viewing] || {})[h.id];
      var row = document.createElement('div');
      row.className = 'card' + (status ? ' done' : '');
      var s = streak(data, h.id, today);
      var mv = h.measure ? getMeasure(data, viewing, h.id) : 0;
      var field = h.measure ? '<div class="measure"><input type="number" inputmode="decimal" min="0" step="any" data-m="' + h.id +
        '" placeholder="0" value="' + (mv || '') + '" aria-label="' + h.measure.label + '"> <span>' + h.measure.label + '</span></div>' : '';
      var info = '<div class="info"><div class="name">' + h.name + '</div><div class="sub">' + h.full +
        (h.small ? ' &middot; smaller: ' + h.small : '') + '</div>' + field +
        '<div class="streak">' + (s ? s + (s === 1 ? ' day' : ' days') + ' in a row' : 'Start today') + '</div></div>';
      var btns = '<div class="btns"><button data-id="' + h.id + '" data-s="full" class="' + (status === 'full' ? 'on' : (h.measure && h.measure.goal && !h.small && status === 'small' ? 'small on' : '')) + '">Done</button>' +
        (h.small ? '<button data-id="' + h.id + '" data-s="small" class="small ' + (status === 'small' ? 'on' : '') + '">Smaller</button>' : '') + '</div>';
      row.innerHTML = info + btns;
      list.appendChild(row);
    });

    var prefix = calKey;
    var rows = '<tr><th></th><th>Days</th><th>Total</th><th>Streak</th></tr>';
    var total = 0;
    HABITS.forEach(function (h) {
      var m = monthStats(data, h.id, prefix);
      total += (h.measure && !h.fullMin) ? (h.measure.unit === 'min' ? m.measure : 0) : m.minutes;
      rows += '<tr><td>' + h.name + '</td><td>' + m.days + (m.small ? ' <span class="muted">(' + m.small + ' smaller)</span>' : '') +
        '</td><td>' + monthCell(h, m) + '</td><td>' + streak(data, h.id, today) + '</td></tr>';
    });
    renderCalendar();
    el('monthTable').innerHTML = rows;
    el('monthTotal').textContent = total ? 'Total timed practice this month: ' + fmtMinutes(total) : '';
  };

  // Month calendar: one row per habit, one column per day. Gold tick = done, teal tick = smaller version.
  var renderCalendar = function () {
    var y = +calKey.slice(0, 4), mo = +calKey.slice(5, 7) - 1;
    var n = new Date(y, mo + 1, 0).getDate();
    el('calTitle').textContent = MONTHS[mo] + ' ' + y;
    el('calNext').disabled = calKey >= today.slice(0, 7);
    var html = '<tr><th class="nm"></th>';
    for (var i = 1; i <= n; i++) {
      var kk = calKey + '-' + pad(i);
      html += '<th class="dn' + (kk === today ? ' today' : '') + (kk === viewing ? ' sel' : '') + '">' + i + '</th>';
    }
    html += '</tr>';
    HABITS.forEach(function (h) {
      html += '<tr><td class="nm">' + h.name + '</td>';
      for (var i = 1; i <= n; i++) {
        var k = calKey + '-' + pad(i), st = (data[k] || {})[h.id];
        var cls = k > today ? 'c future' : (st === 'full' ? 'c full' : (st === 'small' ? 'c small' : 'c'));
        html += '<td class="' + cls + '"' + (k <= today ? ' data-day="' + k + '"' : '') + '>' + (st ? '&#10003;' : '') + '</td>';
      }
      html += '</tr>';
    });
    html += '<tr class="sumrow"><td class="nm">Done</td>';
    for (var i = 1; i <= n; i++) {
      var k2 = calKey + '-' + pad(i);
      html += '<td class="c sum"' + (k2 <= today ? ' data-day="' + k2 + '"' : '') + '>' + (k2 <= today && data[k2] ? doneCount(data, k2) : '') + '</td>';
    }
    html += '</tr>';
    var wrap = el('calWrap'), keep = wrap.scrollLeft;
    el('calGrid').innerHTML = html;
    if (calScroll) {
      var t = el('calGrid').querySelector('th.today') || el('calGrid').querySelector('th.sel');
      wrap.scrollLeft = t ? Math.max(0, t.offsetLeft - wrap.clientWidth / 2) : 0;
      calScroll = false;
    } else wrap.scrollLeft = keep;
  };
  el('calGrid').addEventListener('click', function (e) {
    var c = e.target.closest('[data-day]');
    if (!c) return;
    viewing = c.getAttribute('data-day');
    calKey = viewing.slice(0, 7);
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  var shiftMonth = function (by) {
    var y = +calKey.slice(0, 4), mo = +calKey.slice(5, 7) - 1 + by;
    var d2 = new Date(y, mo, 1);
    calKey = d2.getFullYear() + '-' + pad(d2.getMonth() + 1);
    calScroll = true;
    render();
  };
  el('calPrev').addEventListener('click', function () { shiftMonth(-1); });
  el('calNext').addEventListener('click', function () { if (calKey < today.slice(0, 7)) shiftMonth(1); });

  el('habits').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    var hid = b.getAttribute('data-id');
    var hab = HABITS.filter(function (x) { return x.id === hid; })[0];
    var lvBefore = levelInfo(data).level;
    if (hab.measure && hab.measure.goal) {
      // Done = "I reached the goal" (water 3 L, stretching 10 min...); Smaller = the minimum.
      // Tapping a lit button again clears the tick and the number.
      var cur = data[viewing] && data[viewing][hid];
      var wantS = b.getAttribute('data-s');
      if (cur && (wantS === 'full' || cur === wantS)) applyMeasure(data, viewing, hab, 0);
      else applyMeasure(data, viewing, hab, wantS === 'small' ? hab.measure.min : hab.measure.goal);
    } else {
      setStatus(data, viewing, hid, b.getAttribute('data-s'));
    }
    save(data);
    render();
    // Celebrate when something is ticked on (not when it is un-ticked).
    var lvNow = levelInfo(data).level;
    if (data[viewing] && data[viewing][hid]) celebrate(e.clientX, e.clientY, lvNow > lvBefore ? 'Level ' + lvNow + '!' : '');
  });
  // Typing minutes at the gym or kilometres run: saves the number and ticks the habit if it isn't ticked yet.
  el('habits').addEventListener('change', function (e) {
    var inp = e.target;
    if (!inp.getAttribute || !inp.getAttribute('data-m')) return;
    var hid = inp.getAttribute('data-m');
    var hab = HABITS.filter(function (x) { return x.id === hid; })[0];
    var lvBefore2 = levelInfo(data).level;
    var newlyTicked = applyMeasure(data, viewing, hab, inp.value);
    save(data);
    render();
    var lvNow2 = levelInfo(data).level;
    if (newlyTicked) celebrate(undefined, undefined, lvNow2 > lvBefore2 ? 'Level ' + lvNow2 + '!' : '');
  });
  el('prev').addEventListener('click', function () { viewing = addDays(viewing, -1); syncMonth(); render(); });
  el('next').addEventListener('click', function () { if (viewing < today) { viewing = addDays(viewing, 1); syncMonth(); render(); } });

  el('export').addEventListener('click', function () {
    var name = 'evolve-backup-' + today + '.json';
    var text = JSON.stringify(data, null, 2);
    var file = null;
    try { file = new File([text], name, { type: 'application/json' }); } catch (e) {}
    // On a phone, offer the share sheet (save to Drive, Files, email it to yourself).
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'Evolve backup' }).catch(function () {});
      return;
    }
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    a.click();
    alert('Backup saved to your Downloads as ' + name + '. It looks like plain text, that is normal. Keep the file safe. To put it back, tap Restore backup and choose it.');
  });
  el('import').addEventListener('change', function (e) {
    var f = e.target.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var incoming = JSON.parse(r.result);
        if (typeof incoming !== 'object' || incoming === null) throw new Error('bad');
        if (confirm('Replace what is on this phone with this backup?')) { data = incoming; save(data); render(); }
      } catch (err) { alert('That file is not an Evolve backup.'); }
    };
    r.readAsText(f);
  });

  render();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
}
