'use strict';
/* Phone dashboard: polls /api/state, fills the round speedometer and the data tiles. */

const SWEEP = 270;       // Degrees covered by the ring. The gap sits at the bottom.
const START_ANGLE = 135; // Bottom left, measured clockwise from the positive x axis
const POLL_MS = 400;
const FALLBACK_MAX_KMH = 25;
const NS = 'http://www.w3.org/2000/svg';

/* One continuous arc as the track and one on top of it as the value. */
function arcPath() {
  const r = 88;
  const a0 = START_ANGLE * Math.PI / 180;
  const a1 = (START_ANGLE + SWEEP) * Math.PI / 180;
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
ring.append(track, fill);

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
}

window.addEventListener('storage', e => { if (e.key === 'dash') applyLayout(); });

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
  const maxKmh = s.maxKmh > 0 ? s.maxKmh : FALLBACK_MAX_KMH;
  setText('kmh', String(Math.round(toSpeed(s.kmh))));
  const pct = Math.max(0, Math.min(100, (s.kmh / maxKmh) * 100));
  fill.style.strokeDasharray = `${pct} 200`;
  fill.style.opacity = pct < 0.4 ? 0 : 1;
  /* The arc shifts from the accent color to the limit color as the speed approaches the limit */
  fill.style.color = `color-mix(in srgb, var(--accent) ${100 - Math.round(pct)}%, var(--limit) ${Math.round(pct)}%)`;
  setText('barMax', t('dMax', { n: Math.round(toSpeed(maxKmh)) + ' ' + speedUnit() }));
  topKmh = Math.max(topKmh, s.kmh);

  const mode = $('#mode');
  /* The name of the running profile. Own names win over the default names. */
  let profile = t('dOff');
  if (s.mode) {
    if (s.pname) profile = s.pname;
    else if (s.pid >= 6) profile = t('profileDefault', { n: s.pid - 5 });
    else profile = t(s.master ? 'dMaster' : 'dMode', { n: s.mode });
  }
  mode.textContent = profile;
  mode.classList.toggle('master', !!s.master);
  $('#chipMaster').hidden = !s.master;
  $('#chipZero').hidden = !s.zero;
  $('#chipLock').hidden = !s.locked;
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
  setText('ibat', t('dBatA', { n: fmt(s.ibat, 1) }));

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
}

function setOnline(ok) {
  failures = ok ? 0 : failures + 1;
  const offline = failures >= 3;
  $('#offline').hidden = !offline;
  document.body.classList.toggle('is-offline', offline);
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
