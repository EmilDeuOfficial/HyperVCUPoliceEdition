'use strict';
/* Phone dashboard: polls /api/state, fills the round speedometer and the data tiles. */

const SWEEP = 270;       // Degrees covered by the ring. The gap sits at the bottom.
const START_ANGLE = 135; // Bottom left, measured clockwise from the positive x axis
const POLL_MS = 250;
const FALLBACK_MAX_KMH = 25;
const NS = 'http://www.w3.org/2000/svg';

/* One continuous arc as the track and one on top of it as the value.
   The round ends stick out half a bar width. The path is shortened by that much so the visible ends are exactly at the
   start and the end of the scale. */
const BAR_R = 88;
const BAR_HALF = 6;
const CAP_DEG = BAR_HALF / BAR_R * 180 / Math.PI;

function arcPath() {
  const r = BAR_R;
  const a0 = (START_ANGLE + CAP_DEG) * Math.PI / 180;
  const a1 = (START_ANGLE + SWEEP - CAP_DEG) * Math.PI / 180;
  return `M ${100 + r * Math.cos(a0)} ${100 + r * Math.sin(a0)} A ${r} ${r} 0 1 1 ${100 + r * Math.cos(a1)} ${100 + r * Math.sin(a1)}`;
}

const ring = $('#ring');
const track = document.createElementNS(NS, 'path');
track.setAttribute('d', arcPath());
track.setAttribute('pathLength', '100');
track.setAttribute('class', 'arc-track');
const fill = document.createElementNS(NS, 'path');
fill.setAttribute('d', arcPath());
fill.setAttribute('pathLength', '100');
fill.setAttribute('class', 'arc-fill');
const ticksG = document.createElementNS(NS, 'g');
ticksG.setAttribute('class', 'ticks');

/* Every mark is drawn twice: in gray where the bar is empty and in a soft shade where the colored bar covers it.
   Two masks with the shape of the colored bar cut each version to its part, so a mark under the round tip is split exactly. */
const defs = document.createElementNS(NS, 'defs');
defs.innerHTML = `
  <mask id="maskCovered" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200">
    <path class="mask-arc" d="${arcPath()}" pathLength="100" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round"/>
  </mask>
  <mask id="maskEmpty" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200">
    <rect width="200" height="200" fill="#fff"/>
    <path class="mask-arc" d="${arcPath()}" pathLength="100" fill="none" stroke="#000" stroke-width="12" stroke-linecap="round"/>
  </mask>`;
const maskArcs = [...defs.querySelectorAll('.mask-arc')];
const marksEmpty = document.createElementNS(NS, 'g');
marksEmpty.setAttribute('class', 'empty');
marksEmpty.setAttribute('mask', 'url(#maskEmpty)');
const marksCovered = document.createElementNS(NS, 'g');
marksCovered.setAttribute('class', 'covered');
marksCovered.setAttribute('mask', 'url(#maskCovered)');
const labelsG = document.createElementNS(NS, 'g');
labelsG.setAttribute('class', 'labels');
ticksG.append(marksEmpty, marksCovered, labelsG);
ring.append(defs, track, fill, ticksG); /* the marks are drawn over the bar */

/* Scale marks inside the bar, in the unit of the display (km/h or mph). The long marks (with a number) are a round number apart.
   Marks under the colored part of the bar get a darker shade of its color. */
const TICK_STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
const TICK_SUBS = { 1: 1, 2: 2, 5: 5, 10: 5, 20: 4, 50: 5, 100: 5, 200: 4, 500: 5, 1000: 5, 2000: 4, 5000: 5 }; /* small marks between two labelled ones */
let tickKey = '';

function drawTicks(maxShown, view) {
  const key = view + maxShown.toFixed(1) + units;
  if (key === tickKey) return;
  tickKey = key;
  const step = TICK_STEPS.find(s => maxShown / s <= 8) || 5000;
  const small = step / TICK_SUBS[step];
  const count = Math.floor(maxShown / small + 1e-6);
  const lines = [];
  const labels = [];
  /* Long numbers get a smaller font and sit further inside, so they do not reach into the bar */
  const digits = String(Math.round(maxShown)).length;
  const labelR = digits <= 3 ? 72 : digits === 4 ? 71 : 70;
  labelsG.style.setProperty('--lf', (digits <= 3 ? 8 : digits === 4 ? 7 : 6) + 'px');
  for (let i = 0; i <= count; i++) {
    const value = i * small;
    const major = Math.abs(value / step - Math.round(value / step)) < 1e-6;
    const angle = (START_ANGLE + SWEEP * Math.min(1, value / maxShown)) * Math.PI / 180;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    /* The bar covers radius 82 to 94. The marks stay inside it. */
    const r1 = major ? 84.6 : 86.8, r2 = major ? 91.4 : 89.2; /* shortened by the round ends */
    if (value > 0 && value < maxShown - 1e-6) {
      lines.push(`<line class="${major ? 'major' : ''}" x1="${(100 + r1 * cos).toFixed(2)}" y1="${(100 + r1 * sin).toFixed(2)}" x2="${(100 + r2 * cos).toFixed(2)}" y2="${(100 + r2 * sin).toFixed(2)}"/>`);
    }
    if (major) labels.push(`<text x="${(100 + labelR * cos).toFixed(2)}" y="${(100 + labelR * sin).toFixed(2)}">${Math.round(value)}</text>`);
  }
  marksEmpty.innerHTML = lines.join('');
  marksCovered.innerHTML = lines.join('');
  labelsG.innerHTML = labels.join('');
}


/* Applies the layout chosen in the settings: card order and visibility, columns, speedometer size, indicators. */
const DIAL_P = { s: '.8fr', m: '1.15fr', l: '1.8fr' };
const DIAL_L = { s: '.7fr', m: '1fr', l: '1.5fr' };

function applyLayout() {
  const d = loadDash();
  let visible = 0;
  d.order.forEach((id, i) => {
    const el = document.getElementById(id);
    if (!el) return;
    const hide = d.hidden.includes(id);
    el.hidden = hide;
    el.style.order = i;
    el.classList.toggle('no-sub', d.hideSub.includes(id));
    el.classList.toggle('no-bar', d.hideBar.includes(id));
    if (!hide) visible++;
  });
  const colsP = d.cols || (visible <= 4 ? 2 : 3);
  const colsL = d.cols || (visible <= 6 ? 3 : 4);
  const tiles = $('.tiles');
  tiles.style.setProperty('--cols-p', colsP);
  tiles.style.setProperty('--rows-p', Math.max(1, Math.ceil(visible / colsP)));
  tiles.style.setProperty('--cols-l', colsL);
  tiles.style.setProperty('--rows-l', Math.max(1, Math.ceil(visible / colsL)));
  const main = $('.dash-main');
  main.classList.toggle('no-tiles', visible === 0);
  main.style.setProperty('--dial-p', DIAL_P[d.dial]);
  main.style.setProperty('--dial-l', DIAL_L[d.dial]);
  $('.turn').hidden = !d.turn;
  ticksG.style.display = d.ticks ? '' : 'none';
  dialView = d.dialView;
  if (lastState) render(lastState);
}

window.addEventListener('storage', e => { if (e.key === 'dash') applyLayout(); });

/* The arc follows the speed smoothly: every frame it moves a part of the way to the latest value.
   The tip of the arc is exactly at the speed on the scale (not half a bar width further, as the round end would show it). */
let targetPct = 0;
let ringInvert = false; /* battery and range: the ring turns to the limit color when the value is low */
let shownPct = 0;
let lastFrame = 0;
const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function paintArc(pct) {
  const tipDeg = SWEEP * pct / 100;
  const dashDeg = tipDeg - 2 * CAP_DEG; /* the path starts CAP_DEG after the scale start and the round end adds CAP_DEG beyond the dash */
  const dashPct = Math.max(0, Math.min(100, 100 * dashDeg / (SWEEP - 2 * CAP_DEG)));
  fill.style.strokeDasharray = `${dashPct.toFixed(3)} 200`;
  fill.style.opacity = tipDeg < 0.6 ? 0 : 1;
  /* The arc shifts from the accent color to the limit color as the speed approaches the limit */
  const share = Math.round(ringInvert ? 100 - pct : pct);
  const mix = `color-mix(in srgb, var(--accent) ${100 - share}%, var(--limit) ${share}%)`;
  fill.style.color = mix;
  ticksG.style.setProperty('--fillc', mix);
  /* The masks follow the colored bar, so every mark is split exactly where the bar ends */
  for (const m of maskArcs) {
    m.style.strokeDasharray = `${dashPct.toFixed(3)} 200`;
    m.style.visibility = tipDeg < 0.6 ? 'hidden' : 'visible';
  }
}

function frame(ts) {
  const dt = Math.min(100, ts - (lastFrame || ts));
  lastFrame = ts;
  const diff = targetPct - shownPct;
  shownPct = (reduceMotion || Math.abs(diff) < 0.02) ? targetPct : shownPct + diff * (1 - Math.exp(-dt / 80));
  paintArc(shownPct);
  requestAnimationFrame(frame);
}

let failures = 0;
let lastState = null;
let topKmh = 0;

function level(tile, value, warnAt, critAt) {
  tile.classList.toggle('crit', value >= critAt);
  tile.classList.toggle('warn', value >= warnAt && value < critAt);
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function render(s) {
  lastState = s;
  const spec = (DIAL_SPEC[dialView] || DIAL_SPEC.speed)(s);
  spec.max = fitScale(dialView, spec);
  renderDial(spec);
  targetPct = spec.text === '-' ? 0 : Math.max(0, Math.min(100, (spec.v / spec.max) * 100));
  ringInvert = !!spec.invert;
  setText('barMax', t('dMax', { n: fmt(spec.max, 0) + ' ' + spec.u }));
  topKmh = Math.max(topKmh, s.kmh);
  drawTicks(spec.max, dialView);

  const mode = $('#mode');
  /* The name of the running profile. Own names win over the default names. */
  let profile = t('dOff');
  if (s.mode) {
    if (s.pid >= 6) {
      /* Own profile: its name and the gear, for example "Sport, Gang 2" */
      const own = s.pname || t('profileDefault', { n: s.pid - 5 });
      profile = `${own}, ${s.gname || t('dMode', { n: s.mode })}`;
    } else if (s.pname) profile = s.pname;
    else profile = t(s.master ? 'dMaster' : 'dMode', { n: s.mode });
  }
  mode.textContent = profile;
  mode.classList.toggle('master', !!s.master);
  $('#chipMaster').hidden = !s.master;
  $('#chipZero').hidden = !s.zero;
  $('#chipLock').hidden = !s.locked;
  $('#chipValet').hidden = !s.valet;
  $('#chipPolice').hidden = !s.police;
  $('#chipCruise').hidden = !s.cruise;
  if (s.cruise) setText('chipCruise', t('cruiseChip', { n: fmt(toSpeed(s.cruise), 0), u: speedUnit() }));
  $('#chipErr').hidden = !(s.err & 0x30) && !(s.fault > 0);
  $('#indL').classList.toggle('on', !!(s.ind & 1));
  $('#indR').classList.toggle('on', !!(s.ind & 2));

  /* Battery */
  const bat = $('#tBat');
  setText('soc', s.bms ? fmt(s.soc, 0) : '-');
  $('#socBar').style.width = (s.bms ? Math.max(0, Math.min(100, s.soc)) : 0) + '%';
  bat.classList.toggle('crit', s.bms && s.soc < 15);
  bat.classList.toggle('low', s.bms && s.soc >= 15 && s.soc < 30);
  setText('bvolt', fmt(s.volt, 1) + ' V');

  const range = toDist(s.range);
  setText('range', s.bms ? fmt(range, range < 10 ? 1 : 0) : '-');
  setText('remWh', s.bms ? t('dWhLeft', { n: fmt(s.remWh, 0) }) : t('dNoBattery'));

  setText('watt', fmt(s.watt, 0));
  setText('wattPeak', t('dPeak', { n: fmt(s.pkw || 0, 0) }));

  setText('whkm', fmt(toCons(s.whkm), 1));
  setText('duty', t('dDuty', { n: fmt(s.duty * 100, 0) }));

  setText('volt', fmt(s.volt, 1));
  setText('imot', fmt(s.imot, 0));

  setText('tmot', fmt(s.tmot, 0));
  setText('tmotSub', t('dLimit', { n: fmt(s.tmotWarn, 0) }));
  level($('#tMot'), s.tmot, s.tmotWarn * 0.85, s.tmotWarn);

  setText('tfet', fmt(s.tfet, 0));
  setText('tfetSub', t('dLimit', { n: fmt(s.tfetWarn, 0) }));
  level($('#tFet'), s.tfet, s.tfetWarn * 0.85, s.tfetWarn);

  setText('btemp', s.bms ? fmt(s.bmsTemp, 0) : '-');

  const thr = Math.max(0, Math.min(100, s.thr * 100));
  setText('thr', fmt(thr, 0));
  $('#thrBar').style.width = thr + '%';

  const cells = s.cells || [];
  if (s.bms && cells.length > 1) {
    const lo = Math.min(...cells), hi = Math.max(...cells);
    setText('cellSpread', fmt((hi - lo) * 1000, 0));
    setText('cellRange', t('dCellRange', { a: lo.toFixed(2), b: hi.toFixed(2) }));
    level($('#tCells'), (hi - lo) * 1000, 40, 100);
  } else {
    setText('cellSpread', '-');
    setText('cellRange', '-');
  }

  setText('top', fmt(toSpeed(topKmh), 0));

  const trip = tripInfo(s);
  setText('tripKm', fmt(trip.dist, trip.dist < 10 ? 2 : 1));
  setText('tripSub', `${trip.time} · ${t('tripAvgShort', { n: fmt(trip.avg, 0) + ' ' + speedUnit() })}`);
  setText('odo', fmt(trip.odo, trip.odo < 1000 ? 1 : 0));

  renderDisp(s);
  renderWarnings(s);
  if (!$('#sheetCells').hidden) renderCellsSheet(s);
  if (!$('#sheetTrip').hidden) renderTripSheet(trip);
}

/* ---------- Speedometer value ----------
   The big number and the ring show one value, chosen in the settings. The ring uses the unit and a scale of that value. */

/* Next round number at or above x: 1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 10 times a power of ten */
function niceMax(x) {
  if (!(x > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(x)));
  const m = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 10].find(v => v * p >= x * 0.9999);
  return m * p;
}

/* A scale that follows a slowly changing value without jumping: it only changes when the value does not fit or leaves much room */
const scaleMemo = {};
function stableScale(key, want) {
  const old = scaleMemo[key];
  if (old === undefined || want > old || want < old * 0.55) scaleMemo[key] = want;
  return scaleMemo[key];
}

const DIAL_SPEC = {
  speed: s => ({ v: toSpeed(s.kmh), text: String(Math.round(toSpeed(s.kmh))), u: speedUnit(), max: toSpeed(s.maxKmh > 0 ? s.maxKmh : FALLBACK_MAX_KMH) }),
  power: s => ({ v: s.watt, text: fmt(s.watt, 0), u: 'W', max: s.maxA > 0 ? niceMax(s.maxA * Math.max(s.volt, 30)) : 2000 }),
  battery: s => ({ v: s.soc, text: s.bms ? fmt(s.soc, 0) : '-', u: '%', max: 100, invert: true }),
  range: s => {
    const full = toDist(s.bms && s.soc > 5 ? s.range * 100 / s.soc : s.range); /* range of a full battery */
    const r = toDist(s.range);
    return { v: r, text: s.bms ? fmt(r, r < 10 ? 1 : 0) : '-', u: distUnit(), max: stableScale('range' + units, niceMax(Math.max(1, full) * 1.05)), invert: true };
  },
  tmot: s => ({ v: s.tmot, text: fmt(s.tmot, 0), u: '°C', max: niceMax(s.tmotWarn * 1.25) }),
  tfet: s => ({ v: s.tfet, text: fmt(s.tfet, 0), u: '°C', max: niceMax(s.tfetWarn * 1.25) }),
  tpack: s => ({ v: s.bmsTemp, text: s.bms ? fmt(s.bmsTemp, 0) : '-', u: '°C', max: 60 }),
  volt: s => ({ v: s.volt, text: fmt(s.volt, 1), u: 'V', max: stableScale('volt', Math.ceil((s.volt + 3) / 10) * 10) }),
  cur: s => ({ v: s.imot, text: fmt(s.imot, 0), u: 'A', max: s.maxA > 0 ? niceMax(s.maxA) : 40 }),
};

/* When the value goes beyond the scale, the scale grows to the next round number (1340 W: 1000 W becomes 1500 W).
   It goes back to the normal scale after the value stayed well below it for a minute. */
const scaleRaise = {};
function fitScale(view, spec) {
  if (view === 'battery' || spec.text === '-') return spec.max;
  const r = scaleRaise[view] || (scaleRaise[view] = { max: 0, low: 0 });
  if (spec.v > spec.max) {
    r.max = Math.max(r.max, niceMax(spec.v));
    r.low = 0;
  } else if (r.max > spec.max) {
    if (spec.v < r.max * 0.6) {
      if (!r.low) r.low = Date.now();
      if (Date.now() - r.low > 60000) { r.max = 0; r.low = 0; }
    } else {
      r.low = 0;
    }
  }
  return Math.max(spec.max, r.max);
}
document.addEventListener('unitchange', () => { for (const k of Object.keys(scaleRaise)) delete scaleRaise[k]; });

let dialView = loadDash().dialView;

function renderDial(spec) {
  setText('kmh', spec.text);
  setText('dialUnit', spec.u);
  $('#dial').dataset.len = String(Math.min(5, spec.text.replace(/[^0-9]/g, '').length)); /* the more digits, the smaller the number, so it stays inside the scale numbers */
}

/* ---------- Screen of the Joyor display ---------- */

function renderDisp(s) {
  const off = !!s.dispOff;
  const b = $('#dispBtn');
  b.setAttribute('aria-pressed', String(off));
  $('#dispSlash').hidden = !off;
  const text = t(off ? 'dispTurnOn' : 'dispTurnOff');
  b.title = text;
  b.setAttribute('aria-label', text);
}

$('#dispBtn').addEventListener('click', async () => {
  const off = $('#dispBtn').getAttribute('aria-pressed') === 'true';
  try {
    await api('/api/config', { display_off: off ? 0 : 1 });
    toast(t(off ? 'dispOnToast' : 'dispOffToast'));
    if (lastState) { lastState.dispOff = off ? 0 : 1; renderDisp(lastState); }
  } catch (err) {
    toast(t('applyFail'), true);
  }
});

/* ---------- Warnings ---------- */

let warnCfg = loadWarn();
window.addEventListener('storage', e => { if (e.key === 'warn') warnCfg = loadWarn(); });

const acked = new Set();    /* dismissed by a tap, until the warning goes away */
const signalled = new Set(); /* warnings that already vibrated or beeped */
let warnHtml = '';
let audio = null;

function unlockAudio() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch (err) { /* no sound available */ }
}
document.addEventListener('pointerdown', unlockAudio, { passive: true });

function beep(times) {
  if (!audio || audio.state !== 'running') return; /* the browser allows sound only after a tap on the page */
  for (let i = 0; i < times; i++) {
    const start = audio.currentTime + i * 0.28;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start + 0.2);
  }
}

function signal(fresh) {
  const crit = fresh.some(w => w.level === 'crit');
  const tapped = !navigator.userActivation || navigator.userActivation.hasBeenActive; /* the browser blocks vibration before the first tap */
  if (warnCfg.vib && navigator.vibrate && tapped) navigator.vibrate(crit ? [300, 120, 300, 120, 300] : [200]);
  if (warnCfg.snd) beep(crit ? 3 : 2);
}

function renderWarnings(s) {
  const list = evalWarnings(s, warnCfg);
  const active = new Set(list.map(w => w.id));
  for (const id of [...acked]) if (!active.has(id)) acked.delete(id);
  for (const id of [...signalled]) if (!active.has(id)) signalled.delete(id);
  const shown = list.filter(w => !acked.has(w.id));
  const fresh = shown.filter(w => !signalled.has(w.id));
  if (fresh.length) {
    fresh.forEach(w => signalled.add(w.id));
    signal(fresh);
  }
  const html = shown.map(w => `<button type="button" class="warn-pill ${w.level}" data-warn="${w.id}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.2"/></svg>${esc(w.text)}</button>`).join('');
  if (html !== warnHtml) {
    warnHtml = html;
    $('#warns').innerHTML = html;
  }
  $('#warns').hidden = shown.length === 0;
}

$('#warns').addEventListener('click', e => {
  const pill = e.target.closest('[data-warn]');
  if (!pill) return;
  acked.add(pill.dataset.warn);
  if (lastState) renderWarnings(lastState);
});

/* ---------- Detail sheets ---------- */

function renderCellsSheet(s) {
  const cells = s.bms && s.cells ? s.cells : [];
  $('#cellBars').innerHTML = cellBarsHtml(cells);
  if (cells.length < 2) {
    setText('cellSum', t('dNoBattery'));
    return;
  }
  const lo = Math.min(...cells), hi = Math.max(...cells);
  const avg = cells.reduce((a, b) => a + b, 0) / cells.length;
  setText('cellSum', t('cellsSummary', { d: fmt((hi - lo) * 1000, 0), a: lo.toFixed(3), b: hi.toFixed(3), c: avg.toFixed(3) }));
}

function renderTripSheet(trip) {
  setText('tr-dist', fmt(trip.dist, 2) + ' ' + distUnit());
  setText('tr-time', trip.time);
  setText('tr-avg', fmt(trip.avg, 1) + ' ' + speedUnit());
  setText('tr-max', fmt(trip.max, 1) + ' ' + speedUnit());
  setText('tr-wh', fmt(trip.wh, 0) + ' Wh');
  setText('tr-cons', trip.cons === null ? '-' : fmt(trip.cons, 1) + ' ' + consUnit());
  setText('tr-odo', fmt(trip.odo, 1) + ' ' + distUnit());
}

let sheetOpener = null;

function openSheet(id, opener) {
  sheetOpener = opener || null;
  $('#' + id).hidden = false;
  if (lastState) render(lastState);
  $('[data-close]', $('#' + id)).focus();
}

function closeSheets() {
  $$('.sheet').forEach(sh => { sh.hidden = true; });
  resetTripButton();
  if (sheetOpener) sheetOpener.focus();
  sheetOpener = null;
}

document.addEventListener('click', e => {
  const tile = e.target.closest('[data-sheet]');
  if (tile) { openSheet(tile.dataset.sheet, tile); return; }
  if (e.target.closest('[data-close]') || e.target.classList.contains('sheet')) closeSheets();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeSheets();
  const tile = e.target.closest && e.target.closest('[data-sheet]');
  if (tile && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    openSheet(tile.dataset.sheet, tile);
  }
});

/* Reset trip: the first tap arms the button, the second one resets. */
let resetTimer = 0;
function resetTripButton() {
  clearTimeout(resetTimer);
  resetTimer = 0;
  const b = $('#tripReset');
  b.classList.remove('armed');
  b.textContent = t('tripReset');
}

$('#tripReset').addEventListener('click', async () => {
  if (!resetTimer) {
    $('#tripReset').classList.add('armed');
    $('#tripReset').textContent = t('tripResetConfirm');
    resetTimer = setTimeout(resetTripButton, 3000);
    return;
  }
  resetTripButton();
  try {
    await api('/api/trip/reset', {});
    toast(t('tripResetDone'));
  } catch (err) {
    toast(t('applyFail'), true);
  }
});

function setOnline(ok) {
  failures = ok ? 0 : failures + 1;
  const offline = failures >= 3;
  $('#offline').hidden = !offline;
  document.body.classList.toggle('is-offline', offline);
  if (offline) $('#warns').hidden = true; /* the values are out of date */
}

async function tick() {
  try {
    render(await api('/api/state'));
    setOnline(true);
  } catch (err) {
    setOnline(false);
  }
  setTimeout(tick, POLL_MS);
}

document.addEventListener('langchange', () => { if (lastState) render(lastState); });
document.addEventListener('unitchange', () => { if (lastState) render(lastState); });

/* Keep the screen on while the dashboard is open. */
async function keepAwake() {
  try {
    if ('wakeLock' in navigator && document.visibilityState === 'visible') {
      await navigator.wakeLock.request('screen');
    }
  } catch (err) { /* not supported or denied */ }
}
document.addEventListener('visibilitychange', keepAwake);

const fsBtn = $('#fs');
if (!document.documentElement.requestFullscreen) {
  fsBtn.hidden = true;
} else {
  fsBtn.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
    keepAwake();
  });
}

applyLayout();
keepAwake();
tick();
requestAnimationFrame(frame);
