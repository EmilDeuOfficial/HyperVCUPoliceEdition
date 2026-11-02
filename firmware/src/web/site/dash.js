'use strict';
/* Phone dashboard: polls /api/state and updates the speed bar and the data tiles. */

const SEGMENTS = 28;
const POLL_MS = 400;
const FALLBACK_MAX_KMH = 25;

const barEl = $('#bar');
const segs = Array.from({ length: SEGMENTS }, (_, i) => {
  const s = document.createElement('i');
  /* Blue at low speed, through violet, to red at the limit: a light bar. */
  s.style.setProperty('--c', `hsl(${222 + 130 * (i / (SEGMENTS - 1))} 100% 62%)`);
  barEl.appendChild(s);
  return s;
});

let failures = 0;

function level(tile, value, warnAt, critAt) {
  tile.classList.toggle('crit', value >= critAt);
  tile.classList.toggle('warn', value >= warnAt && value < critAt);
}

function render(s) {
  const maxKmh = s.maxKmh > 0 ? s.maxKmh : FALLBACK_MAX_KMH;
  $('#kmh').textContent = String(Math.round(s.kmh));
  const lit = Math.min(SEGMENTS, Math.round((s.kmh / maxKmh) * SEGMENTS));
  segs.forEach((seg, i) => seg.classList.toggle('on', i < lit));
  $('#barMax').textContent = Math.round(maxKmh) + ' km/h';

  const mode = $('#mode');
  mode.textContent = s.mode ? (s.master ? 'Master ' : 'Mode ') + s.mode : 'Off';
  mode.classList.toggle('master', !!s.master);
  $('#chipMaster').hidden = !s.master;
  $('#chipZero').hidden = !s.zero;
  $('#chipLock').hidden = !s.locked;
  $('#chipErr').hidden = !(s.err & 0x30) && !(s.fault > 0);
  $('#indL').classList.toggle('on', !!(s.ind & 1));
  $('#indR').classList.toggle('on', !!(s.ind & 2));

  /* Battery */
  const bat = $('#tBat');
  $('#soc').textContent = s.bms ? fmt(s.soc, 0) : '-';
  $('#socBar').style.width = (s.bms ? Math.max(0, Math.min(100, s.soc)) : 0) + '%';
  bat.classList.toggle('crit', s.bms && s.soc < 15);
  bat.classList.toggle('low', s.bms && s.soc >= 15 && s.soc < 30);
  $('#bvolt').textContent = fmt(s.volt, 1) + ' V';

  $('#range').textContent = s.bms ? fmt(s.range, s.range < 10 ? 1 : 0) : '-';
  $('#remWh').textContent = s.bms ? fmt(s.remWh, 0) + ' Wh left' : 'No battery data';

  $('#watt').textContent = fmt(s.watt, 0);
  $('#ibat').textContent = fmt(s.ibat, 1) + ' A battery';

  $('#whkm').textContent = fmt(s.whkm, 1);
  $('#duty').textContent = 'Duty ' + fmt(s.duty * 100, 0) + ' %';

  $('#tmot').textContent = fmt(s.tmot, 0);
  $('#tmotSub').textContent = 'Limit ' + fmt(s.tmotWarn, 0) + ' °C';
  level($('#tMot'), s.tmot, s.tmotWarn * 0.85, s.tmotWarn);

  $('#tfet').textContent = fmt(s.tfet, 0);
  $('#tfetSub').textContent = 'Limit ' + fmt(s.tfetWarn, 0) + ' °C';
  level($('#tFet'), s.tfet, s.tfetWarn * 0.85, s.tfetWarn);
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

/* Keep the screen on while the dashboard is open. */
let wakeLock = null;
async function keepAwake() {
  try {
    if ('wakeLock' in navigator && document.visibilityState === 'visible') {
      wakeLock = await navigator.wakeLock.request('screen');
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

keepAwake();
tick();
