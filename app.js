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

// Water cups: one cup = 250 ml. Tapping cup n fills up to n cups; tapping the last filled cup takes one away.
var CUP_L = 0.25;
function waterCups(litres) { return Math.floor((litres || 0) / CUP_L + 1e-9); }
function tapCup(litres, n) { var f = waterCups(litres); return (f === n ? n - 1 : n) * CUP_L; }
function fmtLitres(v) { return (Math.round(v * 100) / 100) + ' L'; }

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

/* ---------- check-in + voice journal (per day, stored on the day it is viewed) ----------
   data[day].sl = { bed: '23:30', wake: '06:00' }   bed = the night before, wake = that morning
   data[day].am = ['foggy', 'sore']                  how the morning felt (tap as many as apply)
   data[day].pm = 1..5                               evening mood face
   data[day].j  = { t: 'text', s: true, at: '...' }  journal entry (s = submitted, otherwise a draft) */

var MORNING = ['foggy', 'exhausted', 'sore', 'tired', 'okay', 'rested', 'happy', 'excited', 'bounced out of bed'];
var EVENING = [
  { v: 1, e: '😞', w: 'rough' }, { v: 2, e: '😕', w: 'low' }, { v: 3, e: '😐', w: 'okay' },
  { v: 4, e: '🙂', w: 'good' }, { v: 5, e: '😄', w: 'great' }
];

function tidyDay(data, k) { if (data[k] && Object.keys(data[k]).length === 0) delete data[k]; }

function toMin(t) { var p = String(t || '').split(':'); return (+p[0]) * 60 + (+p[1] || 0); }

// Minutes slept between bed time and wake time (wake is the next morning, so it wraps past midnight).
function sleepMinutes(bed, wake) {
  if (!bed || !wake) return 0;
  var diff = toMin(wake) - toMin(bed);
  if (diff < 0) diff += 1440;
  return diff;
}

function setSleep(data, k, field, val) {
  if (!data[k]) data[k] = {};
  var sl = data[k].sl || {};
  if (val) sl[field] = val; else delete sl[field];
  if (Object.keys(sl).length) data[k].sl = sl; else delete data[k].sl;
  tidyDay(data, k);
  return data;
}

function toggleMorning(data, k, word) {
  if (!data[k]) data[k] = {};
  var a = data[k].am || [];
  var i = a.indexOf(word);
  if (i >= 0) a.splice(i, 1); else a.push(word);
  if (a.length) data[k].am = a; else delete data[k].am;
  tidyDay(data, k);
  return data;
}

// Optional reason a habit wasn't done that day (gym closed, sick...). Kept under data[day].why[habitId].
function setWhy(data, k, id, text) {
  text = String(text || '').replace(/^\s+|\s+$/g, '');
  if (!data[k]) data[k] = {};
  var w = data[k].why || {};
  if (text) w[id] = text; else delete w[id];
  if (Object.keys(w).length) data[k].why = w; else delete data[k].why;
  tidyDay(data, k);
  return data;
}

function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

function setEvening(data, k, v) {
  if (!data[k]) data[k] = {};
  if (data[k].pm === v) delete data[k].pm; else data[k].pm = v;
  tidyDay(data, k);
  return data;
}

// o = "open": true while an entry is being written, false once it is saved. The next time she talks after a
// save (or into an empty box) a new time-stamped entry starts.
function setJournal(data, k, text, submitted, nowIso, open) {
  text = String(text || '').replace(/\s+$/, '');
  if (!text) { if (data[k]) delete data[k].j; tidyDay(data, k); return data; }
  if (!data[k]) data[k] = {};
  var prev = data[k].j;
  data[k].j = { t: text, s: !!submitted, at: nowIso || (prev && prev.at) || '', o: submitted ? false : (open !== undefined ? !!open : !!(prev && prev.o)) };
  return data;
}

// "8:04 pm" style label for the start of an entry.
function timeLabel(d) {
  var h = d.getHours(), m = d.getMinutes();
  return (h % 12 || 12) + ':' + pad(m) + ' ' + (h < 12 ? 'am' : 'pm');
}

// Text so far plus the start of a new entry: a blank line, then "[8:04 pm] ".
function blockStart(existing, label) {
  existing = String(existing || '').replace(/\s+$/, '');
  return (existing ? existing + '\n\n' : '') + '[' + label + '] ';
}

// A stamp with nothing after it (she tapped Start talking, then said nothing) is removed again.
function dropEmptyStamp(text) { return String(text || '').replace(/(\n\n)?\[[^\]\n]+\]\s*$/, ''); }

function countEntries(text) {
  var n = (String(text || '').match(/^\[[^\]\n]+\]/gm) || []).length;
  return n || (String(text || '').trim() ? 1 : 0);
}

// Chrome's voice typing hides swear words as f***, s*** and so on. Put back the word that fits the first
// letter and length. It is a best guess (f + 3 stars can only really be one word), never the star version.
var UNMASK = { f4: 'fuck', f5: 'fucks', f6: 'fucked', f7: 'fucking', s4: 'shit', s5: 'shits', s6: 'shitty', s7: 'shitting',
  b5: 'bitch', b7: 'bastard', b8: 'bullshit', a3: 'ass', a4: 'arse', a7: 'asshole', d4: 'dick', c4: 'cunt', p4: 'piss', p6: 'pissed', m12: 'motherfucker' };
function unmask(text) {
  return String(text || '').replace(/([A-Za-z])(\*+)([A-Za-z]*)/g, function (all, first, stars, rest) {
    var w = UNMASK[first.toLowerCase() + (1 + stars.length + rest.length)];
    if (!w) return all;
    return (first === first.toUpperCase() ? w.charAt(0).toUpperCase() : w.charAt(0)) + w.slice(1);
  });
}

// Add spoken words to the text so far: one space between, capital letter at the start of a sentence.
function joinText(base, add) {
  add = String(add || '').replace(/^\s+|\s+$/g, '');
  base = String(base || '').replace(/\s+$/, '');
  if (!add) return base;
  if (!base || /[.!?\]]$/.test(base)) add = add.charAt(0).toUpperCase() + add.slice(1);
  return base ? base + ' ' + add : add;
}

// Everything written down, oldest first, as plain text. For keeping, or for handing to an AI to look for patterns.
function journalExport(data, from, to) {
  var names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var out = [];
  Object.keys(data).sort().forEach(function (k) {
    if ((from && k < from) || (to && k > to)) return;
    var day = data[k];
    if (!(day.sl || day.am || day.pm || day.j || day.why)) return;
    var lines = [k + ' (' + names[parseKey(k).getDay()] + ')'];
    if (day.sl && (day.sl.bed || day.sl.wake)) {
      var mins = sleepMinutes(day.sl.bed, day.sl.wake);
      lines.push('Sleep: to bed ' + (day.sl.bed || '?') + ', woke ' + (day.sl.wake || '?') + (mins ? ' (' + fmtMinutes(mins) + ')' : ''));
    }
    if (day.am && day.am.length) lines.push('Morning felt: ' + day.am.join(', '));
    if (day.pm) {
      var f = EVENING.filter(function (x) { return x.v === day.pm; })[0];
      lines.push('Evening mood: ' + day.pm + ' of 5 (' + f.w + ')');
    }
    var done = HABITS.filter(function (h) { return day[h.id]; }).map(function (h) { return h.name + (day[h.id] === 'small' ? ' (smaller)' : ''); });
    if (done.length) lines.push('Habits done: ' + done.join(', '));
    var skipped = HABITS.filter(function (h) { return day.why && day.why[h.id] && !day[h.id]; }).map(function (h) { return h.name + ' (' + day.why[h.id] + ')'; });
    if (skipped.length) lines.push('Not done, and why: ' + skipped.join('; '));
    if (day.j && day.j.t) lines.push('Journal: ' + day.j.t);
    out.push(lines.join('\n'));
  });
  return out.join('\n\n') + (out.length ? '\n' : '');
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
// Every item of a day (each habit, the sleep times, the journal...) gets its own time stamp in day.ts,
// and day.t is the last change. An item that is removed keeps its stamp, so the removal syncs too.
// Two devices then merge item by item: the most recent change to each item wins.
function stampChanges(data) {
  var prev = {};
  try { prev = JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) {}
  var now = Date.now();
  var same = function (x, y) { return JSON.stringify(x) === JSON.stringify(y); };
  Object.keys(data).forEach(function (k) {
    var d = data[k], p = prev[k] || {}, ts = d.ts || {}, changed = false, seen = {};
    Object.keys(d).concat(Object.keys(p)).forEach(function (f) {
      if (f === 't' || f === 'ts' || seen[f]) return;
      seen[f] = 1;
      if (!same(d[f], p[f])) { ts[f] = now; changed = true; }
    });
    if (changed) { d.ts = ts; d.t = now; }
  });
  Object.keys(prev).forEach(function (k) {
    if (data[k]) return;
    var ts = {}, any = false;
    Object.keys(prev[k]).forEach(function (f) { if (f !== 't' && f !== 'ts') { ts[f] = now; any = true; } });
    if (any) data[k] = { t: now, ts: ts };
  });
}

function mergeDay(a, b) {
  var fa = a.ts || {}, fb = b.ts || {}, out = {}, ts = {}, seen = {};
  Object.keys(a).concat(Object.keys(b), Object.keys(fa), Object.keys(fb)).forEach(function (f) {
    if (f === 't' || f === 'ts' || seen[f]) return;
    seen[f] = 1;
    var ta = fa[f] !== undefined ? fa[f] : (a[f] !== undefined ? (a.t || 0) : 0), tb = fb[f] !== undefined ? fb[f] : (b[f] !== undefined ? (b.t || 0) : 0);
    var fromB = tb > ta;
    var src = fromB ? b : a;
    if (src[f] !== undefined) out[f] = src[f];
    ts[f] = fromB ? tb : ta;
  });
  out.t = Math.max(a.t || 0, b.t || 0);
  if (Object.keys(ts).length) out.ts = ts;
  return out;
}

function mergeData(a, b) {
  var out = {};
  Object.keys(a).concat(Object.keys(b)).forEach(function (k) {
    if (out[k]) return;
    out[k] = !a[k] ? b[k] : (!b[k] ? a[k] : mergeDay(a[k], b[k]));
  });
  return out;
}

// JSON with sorted keys, so two copies of the same data compare equal whatever order the server returns them in.
function canon(o) {
  if (Array.isArray(o)) return '[' + o.map(canon).join(',') + ']';
  if (o && typeof o === 'object') return '{' + Object.keys(o).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(o[k]); }).join(',') + '}';
  return JSON.stringify(o);
}

function saveRaw(data) { localStorage.setItem(STORE_KEY, JSON.stringify(data)); }
function save(data) {
  stampChanges(data);
  saveRaw(data);
  if (typeof window !== 'undefined' && window.evolveSaved) window.evolveSaved();
}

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

  var whyOpen = null;   // habit whose "why not" box is open
  var syncMonth = function () { if (viewing.slice(0, 7) !== calKey) { calKey = viewing.slice(0, 7); calScroll = true; } };

  var whyHtml = function (h, status) {
    if (status) return '';
    var reason = ((data[viewing] || {}).why || {})[h.id] || '';
    if (whyOpen === h.id) return '<div class="why"><input type="text" data-why="' + h.id + '" maxlength="200" placeholder="Why not? (optional)" value="' + esc(reason) + '" aria-label="Why ' + h.name + ' was not done"></div>';
    if (reason) return '<div class="why link" data-whyopen="' + h.id + '">Why not: ' + esc(reason) + ' <span>edit</span></div>';
    return '<div class="why link" data-whyopen="' + h.id + '">+ Add a reason (optional)</div>';
  };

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
    HABITS.slice().sort(function (a, b) { return (b.id === 'water') - (a.id === 'water'); }).forEach(function (h) {
      var status = (data[viewing] || {})[h.id];
      var row = document.createElement('div');
      if (h.id === 'water') {
        var lit = getMeasure(data, viewing, 'water'), goal = h.measure.goal, filled = waterCups(lit);
        var total = Math.max(Math.round(goal / CUP_L), filled), cups = '';
        for (var ci = 1; ci <= total; ci++) cups += '<button type="button" class="cup' + (ci <= filled ? ' full' : '') + (ci * CUP_L > goal ? ' extra' : '') + '" data-cup="' + ci + '" aria-label="Cup ' + ci + ' of water"><i></i></button>';
        if (filled >= total) cups += '<button type="button" class="cup add" data-cup="' + (filled + 1) + '" aria-label="One more cup">+</button>';
        var left = goal - lit;
        var wsub = !lit ? 'Goal ' + goal + ' litres. Each cup is 250 ml. Tap a cup each time you drink one.'
          : (left > 0.001 ? fmtLitres(lit) + ' of ' + goal + ' L &middot; <b>' + fmtLitres(left) + ' to go</b>' : fmtLitres(lit) + ' &middot; <b>goal reached</b>');
        var ws = streak(data, h.id, today);
        row.className = 'card waterc' + (status ? ' done' : '');
        row.innerHTML = '<div class="name">Water</div><div class="sub">' + wsub + '</div><div class="cups">' + cups + '</div>' +
          '<div class="streak">' + (ws ? ws + (ws === 1 ? ' day' : ' days') + ' in a row' : 'Start today') + (status === 'small' ? ' &middot; 2 litres counts' : '') + '</div>' + whyHtml(h, status);
        list.appendChild(row);
        return;
      }
      row.className = 'card' + (status ? ' done' : '');
      var s = streak(data, h.id, today);
      var mv = h.measure ? getMeasure(data, viewing, h.id) : 0;
      var field = h.measure ? '<div class="measure"><input type="number" inputmode="decimal" min="0" step="any" data-m="' + h.id +
        '" placeholder="0" value="' + (mv || '') + '" aria-label="' + h.measure.label + '"> <span>' + h.measure.label + '</span></div>' : '';
      var info = '<div class="info"><div class="name">' + h.name + '</div><div class="sub">' + h.full +
        (h.small ? ' &middot; smaller: ' + h.small : '') + '</div>' + field +
        '<div class="streak">' + (s ? s + (s === 1 ? ' day' : ' days') + ' in a row' : 'Start today') + '</div>' + whyHtml(h, status) + '</div>';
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
    renderJournal();
    var wi = list.querySelector('[data-why]');
    if (wi && document.activeElement !== wi) wi.focus();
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
      html += '<td class="c sum"' + (k2 <= today ? ' data-day="' + k2 + '"' : '') + '>' + (k2 <= today && data[k2] ? (doneCount(data, k2) || '') : '') + '</td>';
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
    var cup = e.target.closest('[data-cup]');
    if (cup) {
      var wh = HABITS.filter(function (x) { return x.id === 'water'; })[0];
      var before = data[viewing] && data[viewing].water, lvB = levelInfo(data).level;
      var newly = applyMeasure(data, viewing, wh, tapCup(getMeasure(data, viewing, 'water'), +cup.getAttribute('data-cup')));
      save(data);
      render();
      var after = data[viewing] && data[viewing].water, lvN = levelInfo(data).level;
      if (newly || (after === 'full' && before !== 'full')) celebrate(e.clientX, e.clientY, lvN > lvB ? 'Level ' + lvN + '!' : (after === 'full' ? 'Water goal!' : ''));
      return;
    }
    var w = e.target.closest('[data-whyopen]');
    if (w) { whyOpen = w.getAttribute('data-whyopen'); render(); return; }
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
  // The optional "why not" reason: saved when she leaves the box or presses enter.
  el('habits').addEventListener('change', function (e) {
    var inp = e.target;
    if (!inp.getAttribute || !inp.getAttribute('data-why')) return;
    setWhy(data, viewing, inp.getAttribute('data-why'), inp.value);
    whyOpen = null;
    save(data);
    render();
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
  el('prev').addEventListener('click', function () { viewing = addDays(viewing, -1); whyOpen = null; syncMonth(); render(); });
  el('next').addEventListener('click', function () { if (viewing < today) { viewing = addDays(viewing, 1); whyOpen = null; syncMonth(); render(); } });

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

  /* ---------- check-in + voice journal ---------- */

  var ta = el('jText');
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var lastVal = '', rec = null, wantOn = false, base = '', wakeLock = null, jLoaded = null, jNote = '';

  var setNote = function (t) { jNote = t; el('jStatus').textContent = t; };

  var renderJournal = function () {
    var day = data[viewing] || {};
    if (jLoaded !== viewing) {            // a different day: stop listening, load that day's entry
      if (wantOn) stopListening();
      jLoaded = viewing;
      ta.value = (day.j && day.j.t) || ''; lastVal = ta.value;
      jNote = '';
    }
    else if (!wantOn && document.activeElement !== ta && ta.value !== ((day.j && day.j.t) || '')) { ta.value = (day.j && day.j.t) || ''; lastVal = ta.value; }   // entry arrived from another device
    var sl = day.sl || {};
    if (el('sleepBed').value !== (sl.bed || '')) el('sleepBed').value = sl.bed || '';
    if (el('sleepWake').value !== (sl.wake || '')) el('sleepWake').value = sl.wake || '';
    var mins = sleepMinutes(sl.bed, sl.wake);
    el('sleepTotal').textContent = mins ? 'You slept ' + fmtMinutes(mins) + '.' : 'Times are editable any time.';
    var am = el('morning'), pm = el('evening');
    if (!am.firstChild) {
      am.innerHTML = MORNING.map(function (w) { return '<button type="button" class="chip" data-am="' + w + '">' + w + '</button>'; }).join('');
      pm.innerHTML = EVENING.map(function (f) { return '<button type="button" class="face" data-pm="' + f.v + '" aria-label="' + f.w + '"><span>' + f.e + '</span><em>' + f.w + '</em></button>'; }).join('');
    }
    Array.prototype.forEach.call(am.children, function (b) { b.classList.toggle('on', (day.am || []).indexOf(b.getAttribute('data-am')) >= 0); });
    Array.prototype.forEach.call(pm.children, function (b) { b.classList.toggle('on', +b.getAttribute('data-pm') === day.pm); });

    var j = day.j;
    var cnt = countEntries(ta.value);
    el('jCount').textContent = cnt ? cnt + (cnt === 1 ? ' entry' : ' entries') + ' on this day' : '';
    el('jSave').textContent = j && j.s && j.t === ta.value.replace(/\s+$/, '') ? 'Saved. Tap to update' : 'Save entry';
    if (!jNote) {
      el('jStatus').textContent = !j ? '' : (j.s ? 'Entry saved.' : 'Draft kept on this phone. Tap Save entry when you are done.');
    }
    el('jMic').className = wantOn ? 'mic on' : 'mic';
    el('jMic').innerHTML = wantOn ? '&#9208; Pause' : (ta.value ? '&#127908; Keep talking' : '&#127908; Start talking');
    el('jListening').style.display = wantOn ? 'block' : 'none';
  };

  var saveDraft = function (open) {
    var j = data[viewing] && data[viewing].j;
    setJournal(data, viewing, ta.value, false, j && j.at, open);
    save(data);
  };
  // A new time-stamped entry starts when the box is empty or the last entry was saved.
  var needBlock = function (text) { var j = data[viewing] && data[viewing].j; return !String(text).trim() || !(j && j.o); };
  var stampLabel = function () { return viewing === today ? timeLabel(new Date()) : 'added later'; };

  var beginSession = function () {
    rec = new SR();
    rec.lang = 'en-AU';
    rec.continuous = true;
    rec.interimResults = true;
    base = ta.value;
    rec.onresult = function (e) {
      var parts = [];
      for (var i = 0; i < e.results.length; i++) parts.push(e.results[i][0].transcript.replace(/^\s+|\s+$/g, ''));
      ta.value = joinText(base, unmask(parts.join(' '))); lastVal = ta.value;
      ta.scrollTop = ta.scrollHeight;
      saveDraft();
    };
    rec.onerror = function (e) {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        wantOn = false;
        setNote('The microphone is blocked. In Chrome tap the padlock next to the address, allow Microphone, then try again.');
      } else if (e.error === 'network') {
        wantOn = false;
        setNote('Voice typing needs the internet. You can still type, or try again when you are online.');
      }
    };
    rec.onend = function () {
      saveDraft();
      if (wantOn) setTimeout(function () { if (wantOn) beginSession(); }, 250);   // Chrome stops after a long pause: carry on
      else { releaseWake(); renderJournal(); }
    };
    try { rec.start(); } catch (err) { /* already starting */ }
  };

  var holdWake = function () {
    if (navigator.wakeLock && navigator.wakeLock.request) navigator.wakeLock.request('screen').then(function (l) { wakeLock = l; }).catch(function () {});
  };
  var releaseWake = function () { if (wakeLock) { wakeLock.release().catch(function () {}); wakeLock = null; } };

  var startListening = function () {
    if (!SR) { setNote('Voice typing is not available here. Open this in Chrome, or tap the microphone on your keyboard and talk into the box.'); renderJournal(); return; }
    setNote('');
    if (needBlock(ta.value)) { ta.value = blockStart(ta.value, stampLabel()); lastVal = ta.value; saveDraft(true); }
    wantOn = true;
    holdWake();
    beginSession();
    renderJournal();
  };
  var stopListening = function () {
    wantOn = false;
    if (rec) { try { rec.stop(); } catch (err) {} }
    releaseWake();
    var cleaned = dropEmptyStamp(ta.value);
    if (cleaned !== ta.value) { ta.value = cleaned; lastVal = cleaned; saveDraft(false); } else saveDraft();
    renderJournal();
  };

  el('jMic').addEventListener('click', function () { if (wantOn) stopListening(); else startListening(); });
  // Tapping into the box to fix something pauses the microphone, so typing and talking never fight.
  ta.addEventListener('focus', function () { if (wantOn) stopListening(); });
  ta.addEventListener('input', function () {
    setNote('');
    var v = ta.value, open;
    // typing (not talking) into an empty box or after a saved entry also starts a stamped entry
    if (!wantOn && needBlock(lastVal) && v.length > lastVal.length && ta.selectionStart === v.length) {
      ta.value = blockStart(lastVal, stampLabel()) + v.slice(lastVal.length);
      open = true;
    }
    lastVal = ta.value;
    saveDraft(open);
    renderJournal();
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden && wantOn) stopListening(); });

  el('jSave').addEventListener('click', function () {
    if (wantOn) stopListening();
    ta.value = dropEmptyStamp(ta.value); lastVal = ta.value;
    if (!ta.value.replace(/\s+/g, '')) { setNote('Nothing to save yet. Tap Start talking, or type.'); renderJournal(); return; }
    var lvBefore3 = levelInfo(data).level, had = data[viewing] && data[viewing].journal;
    setJournal(data, viewing, ta.value, true, new Date().toISOString());
    if (!had) data[viewing].journal = 'full';     // a saved entry counts as the Journal habit
    save(data);
    setNote('Entry saved.');
    render();
    if (!had) { var lvNow3 = levelInfo(data).level; celebrate(undefined, undefined, lvNow3 > lvBefore3 ? 'Level ' + lvNow3 + '!' : 'Journal done.'); }
  });

  el('sleepBed').addEventListener('change', function () { setSleep(data, viewing, 'bed', this.value); save(data); render(); });
  el('sleepWake').addEventListener('change', function () { setSleep(data, viewing, 'wake', this.value); save(data); render(); });
  el('morning').addEventListener('click', function (e) {
    var b = e.target.closest('[data-am]'); if (!b) return;
    toggleMorning(data, viewing, b.getAttribute('data-am')); save(data); render();
  });
  el('evening').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pm]'); if (!b) return;
    setEvening(data, viewing, +b.getAttribute('data-pm')); save(data); render();
  });

  /* ---------- journal log (every day, newest first) + export for a date range ---------- */

  var loggedDays = function () {
    return Object.keys(data).sort().filter(function (k) { var d = data[k]; return d.sl || d.am || d.pm || d.j || d.why; });
  };
  var renderLog = function () {
    var days = loggedDays();
    if (!el('logFrom').value) el('logFrom').value = days.length ? days[0] : today;
    if (!el('logTo').value) el('logTo').value = today;
    el('logCount').textContent = days.length ? days.length + (days.length === 1 ? ' day' : ' days') + ' logged, from ' + days[0] + '.' : 'Nothing logged yet.';
    if (!el('logBox').open) return;
    el('logList').innerHTML = days.slice().reverse().map(function (k) {
      var d = data[k], dt = parseKey(k), bits = [];
      if (d.j && d.j.t && countEntries(d.j.t) > 1) bits.push(countEntries(d.j.t) + ' entries');
      if (d.sl && (d.sl.bed || d.sl.wake)) { var m = sleepMinutes(d.sl.bed, d.sl.wake); bits.push('Sleep ' + (d.sl.bed || '?') + ' to ' + (d.sl.wake || '?') + (m ? ' (' + fmtMinutes(m) + ')' : '')); }
      if (d.am && d.am.length) bits.push('Morning: ' + d.am.join(', '));
      if (d.pm) bits.push('Evening: ' + EVENING.filter(function (x) { return x.v === d.pm; })[0].e);
      return '<div class="logday" data-day="' + k + '"><div class="logd">' + DAYS[dt.getDay()] + ' ' + dt.getDate() + ' ' + MONTHS[dt.getMonth()] + ' ' + dt.getFullYear() + '</div>' +
        (bits.length ? '<div class="logm">' + esc(bits.join(' · ')) + '</div>' : '') +
        (d.j && d.j.t ? '<div class="logt">' + esc(d.j.t) + '</div>' : '') + '</div>';
    }).join('') || '<div class="logm">Your check-ins and journal entries will build up here, one day after another.</div>';
  };
  var origRenderJournal = renderJournal;
  renderJournal = function () { origRenderJournal(); renderLog(); };
  el('logBox').addEventListener('toggle', renderLog);
  el('logList').addEventListener('click', function (e) {
    var c = e.target.closest('[data-day]'); if (!c) return;
    viewing = c.getAttribute('data-day'); calKey = viewing.slice(0, 7); calScroll = true; whyOpen = null;
    render(); window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  var preset = function (n) {
    var days = loggedDays();
    el('logTo').value = today;
    el('logFrom').value = n ? addDays(today, -(n - 1)) : (days.length ? days[0] : today);
  };
  el('logLast7').addEventListener('click', function () { preset(7); });
  el('logLast30').addEventListener('click', function () { preset(30); });
  el('logAll').addEventListener('click', function () { preset(0); });
  var rangeText = function () {
    var f = el('logFrom').value, t = el('logTo').value;
    var text = journalExport(data, f, t);
    if (!text) { el('logNote').textContent = 'Nothing logged between those dates.'; return null; }
    return { text: text, f: f, t: t };
  };
  el('logCopy').addEventListener('click', function () {
    var r = rangeText(); if (!r) return;
    var done = function () { el('logNote').textContent = 'Copied. Paste it straight into a chat with an AI or into a note.'; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(r.text).then(done).catch(function () { el('logNote').textContent = 'Could not copy. Use Save as file instead.'; });
    else el('logNote').textContent = 'Copy is not available here. Use Save as file instead.';
  });
  el('logSave').addEventListener('click', function () {
    var r = rangeText(); if (!r) return;
    var name = 'evolve-journal-' + r.f + '-to-' + r.t + '.txt', file = null;
    try { file = new File([r.text], name, { type: 'text/plain' }); } catch (e) {}
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: 'Evolve journal' }).catch(function () {}); el('logNote').textContent = 'Choose where to keep ' + name; return; }
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([r.text], { type: 'text/plain' }));
    a.download = name; a.click();
    el('logNote').textContent = 'Saved to your Downloads as ' + name;
  });

  /* ---------- sync between phone and computer (private Supabase account) ---------- */

  var SUPA = { url: 'https://smplgoxdgtipambjeeau.supabase.co', key: 'sb_publishable_-8SeaOIIBVZuBs9yBb9Iiw_AGxZg7xU' };   // filled in once the Supabase project exists (see supabase-setup.sql)
  var AUTH_KEY = 'evolve.auth';
  var syncing = false, syncTimer = null, syncAgainFlag = false, syncStarted = 0;
  // fetch that gives up after 15 seconds, so a bad connection can never leave sync stuck
  var tfetch = function (url, opts) {
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 15000);
    opts = opts || {};
    if (ctl) opts.signal = ctl.signal;
    return fetch(url, opts).then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; });
  };

  var getAuth = function () { try { return JSON.parse(localStorage.getItem(AUTH_KEY)); } catch (e) { return null; } };
  var setAuth = function (r) {
    if (!r) { localStorage.removeItem(AUTH_KEY); return; }
    localStorage.setItem(AUTH_KEY, JSON.stringify({ access: r.access_token, refresh: r.refresh_token, exp: Math.floor(Date.now() / 1000) + (r.expires_in || 3600), uid: r.user && r.user.id, email: r.user && r.user.email }));
  };
  var setSyncNote = function (t) { el('syncStatus').textContent = t; };
  var timeNow = function () { return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };

  var authCall = function (grant, body) {
    return tfetch(SUPA.url + '/auth/v1/token?grant_type=' + grant, { method: 'POST', headers: { apikey: SUPA.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error_description || j.msg || 'Sign in failed'); return j; }); });
  };
  var token = function () {
    var au = getAuth();
    if (!au) return Promise.reject(new Error('signed out'));
    if (au.exp - 60 > Date.now() / 1000) return Promise.resolve(au);
    return authCall('refresh_token', { refresh_token: au.refresh }).then(function (r) { setAuth(r); return getAuth(); })
      .catch(function (e) { if (!navigator.onLine) throw e; setAuth(null); showSync(); throw new Error('signed out'); });
  };

  var syncNow = function () {
    if (!SUPA.url || !getAuth()) return;
    if (syncing && Date.now() - syncStarted > 40000) syncing = false;   // a stuck sync never blocks the next one
    if (syncing) { syncAgainFlag = true; return; }
    var ae = document.activeElement;
    if (ae && ae.tagName === 'INPUT' && el('habits').contains(ae)) return;   // never disturb a number being typed
    syncing = true; syncStarted = Date.now();
    setSyncNote('Syncing...');
    token().then(function (au) {
      var h = { apikey: SUPA.key, Authorization: 'Bearer ' + au.access };
      return tfetch(SUPA.url + '/rest/v1/evolve_data?select=data&limit=1', { headers: h }).then(function (r) {
        if (!r.ok) throw new Error('pull ' + r.status);
        return r.json();
      }).then(function (rows) {
        var remote = (rows[0] && rows[0].data) || {};
        var merged = mergeData(data, remote);
        var localChanged = canon(merged) !== canon(data);
        if (localChanged) { data = merged; saveRaw(data); render(); }
        if (canon(merged) === canon(remote)) return;
        return tfetch(SUPA.url + '/rest/v1/evolve_data', {
          method: 'POST',
          headers: { apikey: SUPA.key, Authorization: 'Bearer ' + au.access, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({ user_id: au.uid, data: merged, updated_at: new Date().toISOString() })
        }).then(function (r) { if (!r.ok) throw new Error('push ' + r.status); });
      });
    }).then(function () { setSyncNote('Synced at ' + timeNow()); })
      .catch(function (e) { if (String(e.message) !== 'signed out') setSyncNote(navigator.onLine ? 'Could not sync (' + e.message + '). Your data is safe on this device.' : 'Offline. It will sync when you are back online.'); })
      .then(function () { syncing = false; if (syncAgainFlag) { syncAgainFlag = false; setTimeout(syncNow, 300); } });
  };

  function showSync() {
    var on = !!SUPA.url, au = getAuth();
    el('syncBox').style.display = on ? 'block' : 'none';
    if (!on) return;
    el('syncIn').style.display = au ? 'none' : 'block';
    el('syncOut').style.display = au ? 'block' : 'none';
    el('syncWho').textContent = au ? 'Signed in as ' + au.email : '';
    el('privacyLine').textContent = au ? 'Synced privately to your own account on every device you sign in to. Still save a backup now and then.' : 'Everything stays on this device until you sign in to sync. Save a backup now and then.';
    if (!au) setSyncNote('Not syncing yet. Sign in to link your phone and computer.');
  }

  window.evolveSaved = function () {
    if (!SUPA.url || !getAuth()) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncNow, 1500);
  };
  el('syncGo').addEventListener('click', function () {
    var em = el('syncEmail').value.trim(), pw = el('syncPass').value;
    if (!em || !pw) { setSyncNote('Type your email and password.'); return; }
    setSyncNote('Signing in...');
    authCall('password', { email: em, password: pw }).then(function (r) { setAuth(r); el('syncPass').value = ''; showSync(); syncNow(); })
      .catch(function (e) { setSyncNote('Could not sign in: ' + e.message); });
  });
  el('syncAgain').addEventListener('click', function () { syncing = false; syncNow(); });
  el('syncOff').addEventListener('click', function () { if (confirm('Sign out on this device? Your data stays here and online.')) { setAuth(null); showSync(); } });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) syncNow(); });
  window.addEventListener('online', syncNow);
  setInterval(function () { if (!document.hidden) syncNow(); }, 30000);
  showSync();
  syncNow();

  render();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
}
