'use strict';
/* Shared helpers for the settings app and the phone dashboard.
   Opening any page from disk (file://) or with ?demo switches to simulated data, so the UI can be tried on a PC without hardware. */

const DEMO = location.protocol === 'file:' || /[?&]demo(=|&|$)/.test(location.search);

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* Escapes text that is put into HTML. */
function esc(text) {
  return String(text).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function fmt(v, digits = 0) {
  return Number.isFinite(v) ? v.toFixed(digits) : '-';
}

/* GET when data is undefined, otherwise POST as form data. */
async function api(path, data) {
  if (DEMO) return demoApi(path, data);
  const opt = data === undefined ? {} : { method: 'POST', body: new URLSearchParams(data) };
  const res = await fetch(path, { ...opt, cache: 'no-store' });
  if (!res.ok) {
    const err = new Error('HTTP ' + res.status);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

/* ---------- Theme ----------
   Five base colors, stored per browser. The stylesheet derives borders, muted text and tracks from them. */

const THEME_PRESETS = {
  police: { accent: '#3b7bff', limit: '#ff4258', bg: '#0a0f1d', panel: '#111a2f', text: '#e9eef9' },
  oled:   { accent: '#19d3ff', limit: '#ff3b5c', bg: '#000000', panel: '#0e0e12', text: '#f4f4f6' },
  amber:  { accent: '#ffb224', limit: '#ff4d2e', bg: '#100c06', panel: '#1b150b', text: '#f6ecd9' },
  forest: { accent: '#2fdc9a', limit: '#ffcf3a', bg: '#08120e', panel: '#0f1f18', text: '#e5f3ec' },
  day:    { accent: '#2563eb', limit: '#dc2626', bg: '#eef1f7', panel: '#ffffff', text: '#141b2d' },
};
const THEME_KEYS = ['accent', 'limit', 'bg', 'panel', 'text'];

function lsGet(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; } /* storage can be blocked */
}
function lsSet(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { /* ignore */ }
}

function loadTheme() {
  const theme = { ...THEME_PRESETS.police };
  try {
    const saved = JSON.parse(lsGet('theme') || '{}');
    for (const k of THEME_KEYS) {
      if (/^#[0-9a-f]{6}$/i.test(saved[k])) theme[k] = saved[k];
    }
  } catch (e) { /* use the default */ }
  return theme;
}

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lin = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * lin(n >> 16 & 255) + 0.7152 * lin(n >> 8 & 255) + 0.0722 * lin(n & 255);
}
const isLight = hex => luminance(hex) > 0.4;

function applyTheme(theme) {
  const root = document.documentElement;
  root.style.setProperty('--accent', theme.accent);
  /* Text on the accent color: white, or nearly black when the accent is too bright for white */
  root.style.setProperty('--on-accent', luminance(theme.accent) > 0.3 ? '#07110a' : '#fff');
  root.style.setProperty('--limit', theme.limit);
  root.style.setProperty('--ink', theme.bg);
  root.style.setProperty('--panel', theme.panel);
  root.style.setProperty('--text', theme.text);
  root.style.colorScheme = isLight(theme.bg) ? 'light' : 'dark';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme.bg;
}

function saveTheme(theme) {
  lsSet('theme', JSON.stringify(theme));
}

applyTheme(loadTheme());

/* ---------- Units ----------
   The VCU always reports km/h. mph is only a display setting of this browser. */

const MILE_PER_KM = 0.621371;
let units = lsGet('units') === 'mph' ? 'mph' : 'kmh';

const speedFactor = () => (units === 'mph' ? MILE_PER_KM : 1);
const toSpeed = kmh => kmh * speedFactor();
const fromSpeed = shown => shown / speedFactor();
const toDist = km => km * speedFactor();
const toCons = whPerKm => whPerKm / speedFactor(); /* Wh/km to Wh/mi */
const speedUnit = () => (units === 'mph' ? 'mph' : 'km/h');
const distUnit = () => (units === 'mph' ? 'mi' : 'km');
const consUnit = () => (units === 'mph' ? 'Wh/mi' : 'Wh/km');

function applyUnitLabels() {
  const names = { speed: speedUnit(), dist: distUnit(), cons: consUnit() };
  document.querySelectorAll('[data-unit]').forEach(el => { el.textContent = names[el.dataset.unit]; });
}

function setUnits(u) {
  units = u === 'mph' ? 'mph' : 'kmh';
  lsSet('units', units);
  applyUnitLabels();
  document.dispatchEvent(new CustomEvent('unitchange'));
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', applyUnitLabels);
else applyUnitLabels();

/* ---------- Dashboard layout ----------
   Which cards the dashboard shows, in which order, and how large the speedometer is. Stored per browser. */

/* [id, name key, extras]: sub is the small line under the value, bar is the progress bar */
const DASH_TILES = [
  ['tBat', 'dBattery', { sub: true, bar: true }], ['tRange', 'dRange', { sub: true }], ['tPower', 'dPower', { sub: true }],
  ['tCons', 'dConsumption', { sub: true }], ['tVolt', 'dVoltage', {}], ['tPhase', 'dPhase', {}],
  ['tMot', 'dMotor', { sub: true }], ['tFet', 'dController', { sub: true }], ['tPack', 'dPackTemp', {}],
  ['tThr', 'dThrottle', { bar: true }], ['tCells', 'dCells', { sub: true }], ['tTop', 'dTop', {}],
  ['tTrip', 'dTrip', { sub: true }], ['tOdo', 'dOdo', {}],
];

/* What the speedometer shows: the big number and the ring (with the unit and the scale of that value). Exactly one is chosen. */
const DIAL_VIEWS = [
  ['speed', 'dSpeed'], ['power', 'dPower'], ['battery', 'dBattery'], ['range', 'dRange'], ['tmot', 'dMotor'],
  ['tfet', 'dController'], ['tpack', 'dPackTemp'], ['volt', 'dVoltage'], ['cur', 'dPhase'],
];

function dashDefault() {
  return { order: DASH_TILES.map(x => x[0]), hidden: [], hideSub: [], hideBar: [], dial: 'm', cols: 0, turn: true, ticks: true, dialView: 'speed' };
}

function loadDash() {
  const d = dashDefault();
  try {
    const s = JSON.parse(lsGet('dash') || '{}');
    if (Array.isArray(s.order)) d.order = [...new Set([...s.order.filter(id => d.order.includes(id)), ...d.order])];
    if (Array.isArray(s.hidden)) d.hidden = s.hidden.filter(id => d.order.includes(id));
    if (Array.isArray(s.hideSub)) d.hideSub = s.hideSub.filter(id => d.order.includes(id));
    if (Array.isArray(s.hideBar)) d.hideBar = s.hideBar.filter(id => d.order.includes(id));
    if (['s', 'm', 'l'].includes(s.dial)) d.dial = s.dial;
    if ([0, 2, 3, 4].includes(s.cols)) d.cols = s.cols;
    if (typeof s.turn === 'boolean') d.turn = s.turn;
    if (typeof s.ticks === 'boolean') d.ticks = s.ticks;
    if (DIAL_VIEWS.some(x => x[0] === s.dialView)) d.dialView = s.dialView;
  } catch (e) { /* use the default layout */ }
  return d;
}

function saveDash(d) {
  lsSet('dash', JSON.stringify(d));
}

/* ---------- Warnings ----------
   Evaluated in the browser from the live state, so the limits are stored per device like the dashboard layout.
   A warning shows after the value was beyond its limit for WARN_DELAY and goes away once it is a margin inside the limit again. */

const WARN_DELAY = 1500;
/* dir 1: warn above the limit, -1: warn below it. crit(v) is the limit of the red level. margin is the hysteresis. */
const WARN_RULES = [
  { id: 'tmot', unit: '°C', def: 80, min: 30, max: 150, step: 1, dir: 1, margin: 3, crit: v => v + 10 },
  { id: 'tfet', unit: '°C', def: 80, min: 30, max: 150, step: 1, dir: 1, margin: 3, crit: v => v + 10 },
  { id: 'btemp', unit: '°C', def: 50, min: 20, max: 80, step: 1, dir: 1, margin: 3, crit: v => v + 10 },
  { id: 'soc', unit: '%', def: 15, min: 3, max: 60, step: 1, dir: -1, margin: 2, crit: v => v / 2 },
  { id: 'range', unit: 'dist', def: 3, min: 0.5, max: 50, step: 0.5, dir: -1, margin: 0.5, crit: v => v / 2 },
  { id: 'cellDiff', unit: 'mV', def: 100, min: 20, max: 500, step: 10, dir: 1, margin: 10, crit: v => v * 2 },
  { id: 'cellMin', unit: 'V', def: 3, min: 2.5, max: 3.8, step: 0.05, dir: -1, margin: 0.05, crit: v => v - 0.2 },
  { id: 'cellMax', unit: 'V', def: 4.25, min: 3.9, max: 4.4, step: 0.01, dir: 1, margin: 0.03, crit: v => v + 0.1 },
  { id: 'alarm', flag: true, instant: true },
  { id: 'fault', flag: true },
  { id: 'vesc', flag: true },
];

function warnDefault() {
  const rules = {};
  for (const r of WARN_RULES) rules[r.id] = r.flag ? { on: true } : { on: true, v: r.def };
  return { on: true, vib: true, snd: false, rules };
}

function loadWarn() {
  const w = warnDefault();
  try {
    const s = JSON.parse(lsGet('warn') || '{}');
    for (const k of ['on', 'vib', 'snd']) if (typeof s[k] === 'boolean') w[k] = s[k];
    for (const r of WARN_RULES) {
      const sr = s.rules && s.rules[r.id];
      if (!sr) continue;
      if (typeof sr.on === 'boolean') w.rules[r.id].on = sr.on;
      if (!r.flag && Number.isFinite(sr.v)) w.rules[r.id].v = Math.min(r.max, Math.max(r.min, sr.v));
    }
  } catch (e) { /* use the defaults */ }
  return w;
}

function saveWarn(w) {
  lsSet('warn', JSON.stringify(w));
}

/* Value of each rule in the state, or null when it cannot be known (for example the battery without BMS). */
function warnValues(s) {
  const cells = s.bms && s.cells && s.cells.length > 1 ? s.cells : null;
  return {
    tmot: s.vesc ? s.tmot : null,
    tfet: s.vesc ? s.tfet : null,
    btemp: s.bms ? s.bmsTemp : null,
    soc: s.bms ? s.soc : null,
    range: s.bms && Number.isFinite(s.range) && s.range >= 0 ? s.range : null,
    cellDiff: cells ? (Math.max(...cells) - Math.min(...cells)) * 1000 : null,
    cellMin: cells ? Math.min(...cells) : null,
    cellMax: cells ? Math.max(...cells) : null,
    alarm: s.alarm ? 1 : 0,
    fault: s.fault > 0 ? 1 : 0,
    vesc: s.vesc ? 0 : 1,
  };
}

function warnLevel(r, limit, value, wasActive) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  if (r.flag) return value ? 'crit' : null;
  const m = wasActive ? r.margin : 0;
  const hit = (lim, margin) => (r.dir > 0 ? value >= lim - margin : value <= lim + margin);
  if (hit(r.crit(limit), m)) return 'crit';
  if (hit(limit, m)) return 'warn';
  return null;
}

function warnText(r, value, s) {
  const unit = r.unit === 'dist' ? distUnit() : r.unit;
  let shown = value;
  if (r.id === 'range') shown = fmt(toDist(value), 1);
  else if (r.id === 'cellDiff') shown = fmt(value, 0);
  else if (r.unit === 'V') shown = value.toFixed(2);
  else if (r.flag) shown = r.id === 'fault' ? String(s.fault) : '';
  else shown = fmt(value, 0);
  return t('warn_' + r.id, { v: shown, u: unit });
}

const warnTrack = {};

/* Returns the active warnings, red ones first: [{ id, level, text }] */
function evalWarnings(s, cfg = loadWarn(), now = Date.now()) {
  const values = warnValues(s);
  const out = [];
  for (const r of WARN_RULES) {
    const rule = cfg.rules[r.id];
    const track = warnTrack[r.id] || (warnTrack[r.id] = { since: 0, active: false });
    const level = cfg.on && rule.on ? warnLevel(r, rule.v, values[r.id], track.active) : null;
    if (!level) {
      track.since = 0;
      track.active = false;
      continue;
    }
    if (!track.active) {
      if (!track.since) track.since = now;
      if (!r.instant && now - track.since < WARN_DELAY) continue;
      track.active = true;
    }
    out.push({ id: r.id, level, text: warnText(r, values[r.id], s) });
  }
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'crit' ? -1 : 1));
}

/* ---------- Update check ----------
   The browser asks GitHub for the latest release. The VCU itself has no internet, so this works when the phone has internet
   (for example when the VCU joined your home WiFi) and stays silent otherwise. */

const UPDATE_REPO = 'EmilDeuOfficial/HyperVCUPoliceEdition';

/* "1.3" or "v1.3" to [1, 3]. Returns null for anything else. */
function parseVersion(text) {
  const m = /^v?(\d+)\.(\d+)$/.exec(String(text || '').trim());
  return m ? [Number(m[1]), Number(m[2])] : null;
}

function isNewer(remote, local) {
  const a = parseVersion(remote), b = parseVersion(local);
  if (!a || !b) return false;
  return a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);
}

/* Resolves to { tag, name, url, asset, notes, date } or rejects with an Error whose message is nonet, notfound or failed. */
async function fetchLatestRelease() {
  if (DEMO) {
    await new Promise(r => setTimeout(r, 400));
    return { tag: 'v1.7', name: 'v1.7', url: 'https://github.com/' + UPDATE_REPO + '/releases/tag/v1.7', asset: '', notes: 'Demo release notes.\n- Example change', date: '2026-12-01T10:00:00Z' };
  }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 7000);
  let res;
  try {
    res = await fetch('https://api.github.com/repos/' + UPDATE_REPO + '/releases/latest', { headers: { Accept: 'application/vnd.github+json' }, signal: ctl.signal, cache: 'no-store' });
  } catch (err) {
    throw new Error('nonet');
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 404) throw new Error('notfound'); /* no release yet, or the repository is private */
  if (!res.ok) throw new Error('failed');
  const r = await res.json();
  const bin = (r.assets || []).find(a => /\.bin$/i.test(a.name));
  return { tag: r.tag_name || '', name: r.name || r.tag_name || '', url: r.html_url || '', asset: bin ? bin.browser_download_url : '', notes: r.body || '', date: r.published_at || '' };
}

/* ---------- Cells and trip ---------- */

const CELL_LOW_V = 3.0;
const CELL_HIGH_V = 4.2;

/* One bar per battery cell. The lowest and the highest cell are marked once the cells are 5 mV or more apart. */
function cellBarsHtml(cells) {
  if (!cells || !cells.length) return '';
  const lo = Math.min(...cells), hi = Math.max(...cells);
  const apart = hi - lo >= 0.005;
  return cells.map((c, i) => {
    const pct = Math.max(0, Math.min(100, (c - CELL_LOW_V) / (CELL_HIGH_V - CELL_LOW_V) * 100));
    const cls = apart && c === lo ? ' min' : apart && c === hi ? ' max' : '';
    return `<div class="cell${cls}"><b>${i + 1}</b><span class="bar"><i style="width:${pct.toFixed(0)}%"></i></span><em>${c.toFixed(3)}</em></div>`;
  }).join('');
}

function fmtDuration(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  const two = n => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/* Values of the trip counter in the shown unit. */
function tripInfo(s) {
  const km = Number.isFinite(s.trkm) ? s.trkm : 0;
  const sec = Number.isFinite(s.trs) ? s.trs : 0;
  return {
    dist: toDist(km),
    time: fmtDuration(sec),
    avg: sec > 5 ? toSpeed(km / (sec / 3600)) : 0,
    max: toSpeed(s.trmax || 0),
    wh: s.trwh || 0,
    cons: km > 0.05 ? toCons((s.trwh || 0) / km) : null,
    odo: toDist(s.odo || 0),
  };
}

let toastTimer = 0;
function toast(text, isError = false) {
  let el = $('.toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.classList.toggle('err', isError);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

/* ---------- Demo data ---------- */

function demoEmptyCustom() {
  return { en: 0, name: '', combo: '', gears: [0, 1, 2].map(() => ({ cur: 20, spd: 15, cm: 0, zs: 0, fw: 1, name: '' })) };
}

const demoCfg = {
  modes: [
    [{ cur: 20, spd: 10, cm: 0, zs: 0, name: '' }, { cur: 30, spd: 15, cm: 0, zs: 0, name: '' }, { cur: 35, spd: 21, cm: 0, zs: 0, name: '' }],
    [{ cur: 20, spd: 21, cm: 1, zs: 1, name: '' }, { cur: 35, spd: 21, cm: 1, zs: 1, name: '' }, { cur: 50, spd: 40, cm: 1, zs: 1, name: '' }],
  ],
  /* Every own profile has 3 gears */
  custom: [
    { en: 1, name: 'Sport', combo: '7:4,5:1', gears: [{ cur: 30, spd: 19, cm: 1, zs: 1, name: '' }, { cur: 40, spd: 25, cm: 1, zs: 1, name: '' }, { cur: 50, spd: 32, cm: 1, zs: 1, name: '' }] },
    demoEmptyCustom(), demoEmptyCustom(), demoEmptyCustom(), demoEmptyCustom(), demoEmptyCustom(),
  ],
  masterCombo: '1:3,5:1', policeCombo: '8:3,6:1', comboGap: 1500, comboMinInputs: 3, comboMaxInputs: 12, maxSteps: 6,
  pid: { p: 160, i: 2, d: 50, ilim: 500, ilimneg: -100 },
  brake: { reg: 15, off: 0, ramp: 15 },
  stock: [{ cur: 20, spd: 10, cm: 0, zs: 0 }, { cur: 30, spd: 15, cm: 0, zs: 0 }, { cur: 35, spd: 21, cm: 0, zs: 0 }],
};
/* Throttle curve (-100..100) and ramp (seconds) of every profile, and the theft alarm */
for (const p of [...demoCfg.modes.flat(), ...demoCfg.custom.flatMap(c => c.gears), ...demoCfg.stock]) Object.assign(p, { crv: 0, rmp: 0, fw: 1 });
demoCfg.custom[0].gears[1].crv = 30;
demoCfg.custom[0].gears[1].rmp = 0.8;
demoCfg.alarm = { en: 1, spd: 0.5, dur: 15 };
demoCfg.valet = { on: 0, spd: 15, cur: 25 };
demoCfg.cruise = { en: 1, hold: 3, min: 8 };
demoCfg.fmap = '12:0';
demoCfg.displayOff = 0;
let demoAlarmUntil = 0;

/* Demo version of the clash check of the VCU: equal, or the start or end of another shortcut. */
function demoSteps(text) {
  return text.split(',').filter(Boolean).flatMap(p => { const [t, n] = p.split(':').map(Number); return Array(n).fill(t); });
}
function demoOverlap(a, b) {
  return a === b || (a === 1 && b >= 2 && b <= 4) || (b === 1 && a >= 2 && a <= 4);
}
function demoClash(x, y) {
  const a = demoSteps(x), b = demoSteps(y);
  if (!a.length || !b.length) return false;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  return s.every((v, i) => demoOverlap(v, l[i])) || s.every((v, i) => demoOverlap(v, l[l.length - s.length + i]));
}
function demoComboFree(text, skipSlot, skipMaster) {
  if (!skipMaster && demoClash(text, demoCfg.masterCombo)) return false;
  if (skipSlot !== 'police' && demoClash(text, demoCfg.policeCombo)) return false;
  return !demoCfg.custom.some((p, i) => i !== skipSlot && p.en && demoClash(text, p.combo));
}

const demoWifi = { ssid: '', pass: '', apssid: 'Hyper VCU', appass: 'hypervcu', hidden: 0 };

let demoSoc = 82;
let demoOdo = null; /* odometer value waiting for the confirmation: { km, ok, until } */
const demoTrip = { km: 3.2, wh: 61, s: 640, max: 24.3, odo: 1234.5, last: Date.now() };
function demoState() {
  if (demoOdo && Date.now() >= demoOdo.ok) { demoTrip.odo = demoOdo.km; demoOdo = null; }
  const t = Date.now() / 1000;
  const dtDemo = Math.min(2, (Date.now() - demoTrip.last) / 1000);
  demoTrip.last = Date.now();
  const mode = 1 + Math.floor((t / 20) % 3);
  const maxKmh = demoCfg.modes[0][mode - 1].spd;
  const kmh = Math.max(0, maxKmh * (0.55 + 0.45 * Math.sin(t / 3.5)));
  const thr = Math.min(1, kmh / maxKmh);
  const volt = 52.4 - (100 - demoSoc) * 0.1 - thr * 1.6;
  const ibat = thr * 14 + 0.4;
  demoSoc = Math.max(5, demoSoc - 0.0008);
  const remWh = 640 * demoSoc / 100;
  const whkm = 17 + thr * 7;
  demoTrip.km += kmh * dtDemo / 3600;
  demoTrip.odo += kmh * dtDemo / 3600;
  demoTrip.wh += volt * ibat * dtDemo / 3600;
  demoTrip.s += kmh > 0.5 ? dtDemo : 0;
  demoTrip.max = Math.max(demoTrip.max, kmh);
  demoTrip.peak = Math.max(demoTrip.peak || 0, volt * ibat);
  const demoWarn = /[?&]warn(=|&|$)/.test(location.search); /* ?demo&warn shows some warnings */
  return {
    alarm: Date.now() < demoAlarmUntil, alarms: 0,
    odoPend: demoOdo ? demoOdo.km : -1, odoLeft: demoOdo ? Math.ceil((demoOdo.until - Date.now()) / 1000) : 0,
    pkw: demoTrip.peak, dispOff: demoCfg.displayOff, police: false,
    valet: demoCfg.valet.on, cruise: demoCfg.cruise.en && Math.floor(t / 30) % 2 ? 18 : 0, fprof: -1, fwOk: 1, fwLim: 0,
    odo: demoTrip.odo, trkm: demoTrip.km, trwh: demoTrip.wh, trs: Math.floor(demoTrip.s), trmax: demoTrip.max,
    up: Math.floor(t % 100000),
    vesc: true, bms: true, locked: false, master: false, zero: false, conn: true,
    mode, walk: 0, brake: 0, ind: Math.floor(t / 4) % 3 === 1 ? 1 : 0, light: 1, thr,
    kmh, maxKmh, maxA: demoCfg.modes[0][mode - 1].cur, duty: thr * 0.7,
    volt, ibat, imot: ibat * 1.8, watt: volt * ibat,
    tfet: 38 + thr * 14, tmot: demoWarn ? 93 : 44 + thr * 22, tmotWarn: 80, tfetWarn: 80, fault: 0,
    soc: demoSoc, remWh, bvolt: volt, bamp: ibat, bmsTemp: 27,
    whkm, range: remWh / whkm, err: 0,
    cells: Array.from({ length: 13 }, (_, i) => 3.9 + Math.sin(i + t / 9) * 0.01 - (100 - demoSoc) * 0.004 - (demoWarn && i === 4 ? 0.14 : 0)),
    fp: 'last:3', fpPresent: true,
    target: thr * demoCfg.modes[0][mode - 1].cur,
    pid: Math.floor(t / 40) % 2 ? 6 : mode - 1, pname: Math.floor(t / 40) % 2 ? demoCfg.custom[0].name : '', gname: Math.floor(t / 40) % 2 && mode === 3 ? demoCfg.custom[0].gears[2].name : '',
    perr: 0.4, ierr: 12, derr: -0.1,
  };
}

const demoBoot = Date.now();
function demoDiag() {
  const up = Math.floor((Date.now() - demoBoot) / 1000) + 3600;
  const log = [
    [0, 'Start (power on)'], [2, 'Display connected'], [3, 'BMS connected'], [4, 'VESC connected (FW 6.5)'],
    [900, 'Unlocked'], [2100, 'Temperature warning (motor 81, FET 55 C)'], [2160, 'Temperature back to normal'],
    [3000, 'Locked'], [3010, 'Alarm: moved at 1.2 km/h'], [3500, 'Unlocked'], [3590, 'Settings saved'],
  ].map(([t, m]) => ({ t, m }));
  return {
    up, reset: 'power on', heapFree: 168000, heapMin: 142000, heapSize: 327680, model: 'ESP32-S3', rev: 0, cpu: 240, flashKb: 8192, chipTemp: 41.2,
    wifi: { mode: 'ap', ssid: 'Hyper VCU', ip: '10.13.37.1', rssi: 0, clients: 1 },
    vesc: { ok: 1, fwMajor: 6, fwMinor: 5, fault: 0, wheelMm: 250, poles: 30 },
    bms: 1, display: 1, fp: 1, locked: 0, alarms: 1, log,
  };
}

function demoApi(path, data) {
  return new Promise((resolve, reject) => setTimeout(() => {
    if (path === '/api/state') return resolve(demoState());
    if (path === '/api/alarm/test') {
      demoAlarmUntil = Date.now() + 5000;
      return resolve({ ok: true });
    }
    if (path === '/api/diag') return resolve(demoDiag());
    if (path === '/api/trip/reset') {
      Object.assign(demoTrip, { km: 0, wh: 0, s: 0, max: 0, peak: 0 });
      return resolve({ ok: true });
    }
    if (path === '/api/odo') {
      const km = Number(data && data.km);
      demoOdo = km >= 0 ? { km, ok: Date.now() + 4000, until: Date.now() + 30000 } : null; /* the demo confirms after 4 s */
      return resolve({ ok: true });
    }
    if (path === '/api/info') return resolve({ version: '1.6', edition: 'Police Edition', build: 'demo', date: '2026-11-02', upstream: '0.1.10' });
    if (path === '/api/config') {
      if (data) {
        for (const [k, v] of Object.entries(data)) {
          let m = /^alarm_(en|spd|dur)$/.exec(k);
          if (m) { demoCfg.alarm[m[1]] = +v; continue; }
          m = /^valet_(on|spd|cur)$/.exec(k);
          if (m) { demoCfg.valet[m[1]] = +v; continue; }
          m = /^cruise_(en|hold|min)$/.exec(k);
          if (m) { demoCfg.cruise[m[1]] = +v; continue; }
          if (k === 'fmap') { demoCfg.fmap = String(v); continue; }
          if (k === 'display_off') { demoCfg.displayOff = +v ? 1 : 0; continue; }
          m = /^m(\d)_(\d)_(cur|spd|cm|zs|name|crv|rmp|fw)$/.exec(k);
          if (m) { demoCfg.modes[+m[1]][+m[2]][m[3]] = m[3] === 'name' ? String(v) : +v; continue; }
          m = /^c(\d)_(\d)_(cur|spd|cm|zs|name|crv|rmp|fw)$/.exec(k);
          if (m) { demoCfg.custom[+m[1]].gears[+m[2]][m[3]] = m[3] === 'name' ? String(v) : +v; continue; }
          m = /^c(\d)_(name|en)$/.exec(k);
          if (m) {
            const p = demoCfg.custom[+m[1]];
            if (m[2] === 'name') p.name = String(v);
            else if (+v === 0) { demoCfg.fmap = demoCfg.fmap.split(',').filter(r => r && +r.split(':')[1] !== +m[1]).join(','); Object.assign(p, demoEmptyCustom()); }
            else p.en = 1;
            continue;
          }
          m = /^c(\d)_combo$/.exec(k);
          if (m) {
            if (!demoComboFree(String(v), +m[1], false)) { const err = new Error('HTTP 409'); err.status = 409; return reject(err); }
            demoCfg.custom[+m[1]].combo = String(v);
            continue;
          }
          if (k === 'police_combo') {
            if (!demoComboFree(String(v), 'police', false)) { const err = new Error('HTTP 409'); err.status = 409; return reject(err); }
            demoCfg.policeCombo = String(v);
            continue;
          }
          if (k === 'master_combo') {
            if (!demoComboFree(String(v), -1, true)) { const err = new Error('HTTP 409'); err.status = 409; return reject(err); }
            demoCfg.masterCombo = String(v);
            continue;
          }
          if (k === 'combo_gap') { demoCfg.comboGap = +v; continue; }
          m = /^pid_(p|i|d|ilim|ilimneg)$/.exec(k);
          if (m) { demoCfg.pid[m[1]] = +v; continue; }
          m = /^brk_(reg|off|ramp)$/.exec(k);
          if (m) demoCfg.brake[m[1]] = +v;
        }
        return resolve({ ok: true });
      }
      return resolve(demoCfg);
    }
    if (path === '/api/wifi') {
      if (data) { Object.assign(demoWifi, data); return resolve({ ok: true }); }
      return resolve(demoWifi);
    }
    resolve({ ok: true });
  }, 60));
}
