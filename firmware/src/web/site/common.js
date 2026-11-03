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

function isLight(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lin = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * lin(n >> 16 & 255) + 0.7152 * lin(n >> 8 & 255) + 0.0722 * lin(n & 255) > 0.4;
}

function applyTheme(theme) {
  const root = document.documentElement;
  root.style.setProperty('--accent', theme.accent);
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
];

function dashDefault() {
  return { order: DASH_TILES.map(x => x[0]), hidden: [], hideSub: [], hideBar: [], dial: 'm', cols: 0, turn: true, ticks: true };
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
  } catch (e) { /* use the default layout */ }
  return d;
}

function saveDash(d) {
  lsSet('dash', JSON.stringify(d));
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

const demoCfg = {
  modes: [
    [{ cur: 20, spd: 10, cm: 0, zs: 0, name: '' }, { cur: 30, spd: 15, cm: 0, zs: 0, name: '' }, { cur: 35, spd: 21, cm: 0, zs: 0, name: '' }],
    [{ cur: 20, spd: 21, cm: 1, zs: 1, name: '' }, { cur: 35, spd: 21, cm: 1, zs: 1, name: '' }, { cur: 50, spd: 40, cm: 1, zs: 1, name: '' }],
  ],
  custom: [
    { en: 1, name: 'Sport', cur: 40, spd: 25, cm: 1, zs: 1, combo: '1:4,5:1' },
    { en: 0, name: '', cur: 20, spd: 15, cm: 0, zs: 0, combo: '' },
    { en: 0, name: '', cur: 20, spd: 15, cm: 0, zs: 0, combo: '' },
    { en: 0, name: '', cur: 20, spd: 15, cm: 0, zs: 0, combo: '' },
    { en: 0, name: '', cur: 20, spd: 15, cm: 0, zs: 0, combo: '' },
    { en: 0, name: '', cur: 20, spd: 15, cm: 0, zs: 0, combo: '' },
  ],
  masterCombo: '1:3,5:1', comboGap: 1500, comboMinInputs: 3, comboMaxInputs: 12, maxSteps: 6,
  pid: { p: 160, i: 2, d: 50, ilim: 500, ilimneg: -100 },
  brake: { reg: 15, off: 0, ramp: 15 },
  stock: [{ cur: 20, spd: 10, cm: 0, zs: 0 }, { cur: 30, spd: 15, cm: 0, zs: 0 }, { cur: 35, spd: 21, cm: 0, zs: 0 }],
};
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
  return !demoCfg.custom.some((p, i) => i !== skipSlot && p.en && demoClash(text, p.combo));
}

const demoWifi = { ssid: '', pass: '', apssid: 'Hyper VCU', appass: 'hypervcu', hidden: 0 };

let demoSoc = 82;
function demoState() {
  const t = Date.now() / 1000;
  const mode = 1 + Math.floor((t / 20) % 3);
  const maxKmh = demoCfg.modes[0][mode - 1].spd;
  const kmh = Math.max(0, maxKmh * (0.55 + 0.45 * Math.sin(t / 3.5)));
  const thr = Math.min(1, kmh / maxKmh);
  const volt = 52.4 - (100 - demoSoc) * 0.1 - thr * 1.6;
  const ibat = thr * 14 + 0.4;
  demoSoc = Math.max(5, demoSoc - 0.0008);
  const remWh = 640 * demoSoc / 100;
  const whkm = 17 + thr * 7;
  return {
    up: Math.floor(t % 100000),
    vesc: true, bms: true, locked: false, master: false, zero: false, conn: true,
    mode, walk: 0, brake: 0, ind: Math.floor(t / 4) % 3 === 1 ? 1 : 0, light: 1, thr,
    kmh, maxKmh, duty: thr * 0.7,
    volt, ibat, imot: ibat * 1.8, watt: volt * ibat,
    tfet: 38 + thr * 14, tmot: 44 + thr * 22, tmotWarn: 80, tfetWarn: 80, fault: 0,
    soc: demoSoc, remWh, bvolt: volt, bamp: ibat, bmsTemp: 27,
    whkm, range: remWh / whkm, err: 0,
    cells: Array.from({ length: 13 }, (_, i) => 3.9 + Math.sin(i + t / 9) * 0.01 - (100 - demoSoc) * 0.004),
    fp: 'last:3', fpPresent: true,
    target: thr * demoCfg.modes[0][mode - 1].cur,
    pid: Math.floor(t / 40) % 2 ? 6 : mode - 1, pname: Math.floor(t / 40) % 2 ? demoCfg.custom[0].name : '',
    perr: 0.4, ierr: 12, derr: -0.1,
  };
}

function demoApi(path, data) {
  return new Promise((resolve, reject) => setTimeout(() => {
    if (path === '/api/state') return resolve(demoState());
    if (path === '/api/info') return resolve({ version: '1.2', edition: 'Police Edition', build: 'demo', date: '2026-11-02', upstream: '0.1.10' });
    if (path === '/api/config') {
      if (data) {
        for (const [k, v] of Object.entries(data)) {
          let m = /^m(\d)_(\d)_(cur|spd|cm|zs|name)$/.exec(k);
          if (m) { demoCfg.modes[+m[1]][+m[2]][m[3]] = m[3] === 'name' ? String(v) : +v; continue; }
          m = /^c(\d)_(cur|spd|cm|zs|name|en)$/.exec(k);
          if (m) {
            const p = demoCfg.custom[+m[1]];
            if (m[2] === 'en' && +v === 0) Object.assign(p, { en: 0, name: '', combo: '' });
            else p[m[2] === 'en' ? 'en' : m[2]] = m[2] === 'name' ? String(v) : +v;
            continue;
          }
          m = /^c(\d)_combo$/.exec(k);
          if (m) {
            if (!demoComboFree(String(v), +m[1], false)) { const err = new Error('HTTP 409'); err.status = 409; return reject(err); }
            demoCfg.custom[+m[1]].combo = String(v);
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
