'use strict';
/* Shared helpers for the settings app and the phone dashboard.
   Opening any page from disk (file://) or with ?demo switches to simulated data, so the UI can be tried on a PC without hardware. */

const DEMO = location.protocol === 'file:' || /[?&]demo(=|&|$)/.test(location.search);

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function fmt(v, digits = 0) {
  return Number.isFinite(v) ? v.toFixed(digits) : '-';
}

/* GET when data is undefined, otherwise POST as form data. */
async function api(path, data) {
  if (DEMO) return demoApi(path, data);
  const opt = data === undefined ? {} : { method: 'POST', body: new URLSearchParams(data) };
  const res = await fetch(path, { ...opt, cache: 'no-store' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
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
    [{ cur: 20, spd: 10, cm: 0, zs: 0 }, { cur: 30, spd: 15, cm: 0, zs: 0 }, { cur: 35, spd: 21, cm: 0, zs: 0 }],
    [{ cur: 20, spd: 21, cm: 1, zs: 1 }, { cur: 35, spd: 21, cm: 1, zs: 1 }, { cur: 50, spd: 40, cm: 1, zs: 1 }],
  ],
  pid: { p: 160, i: 2, d: 50, ilim: 500, ilimneg: -100 },
  brake: { reg: 15, off: 0, ramp: 15 },
  fp: true,
};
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
    v: '0.1.10-demo', up: Math.floor(t % 100000),
    vesc: true, bms: true, locked: false, master: false, zero: false, conn: true,
    mode, walk: 0, brake: 0, ind: Math.floor(t / 4) % 3 === 1 ? 1 : 0, light: 1, thr,
    kmh, maxKmh, duty: thr * 0.7,
    volt, ibat, imot: ibat * 1.8, watt: volt * ibat,
    tfet: 38 + thr * 14, tmot: 44 + thr * 22, tmotWarn: 80, tfetWarn: 80, fault: 0,
    soc: demoSoc, remWh, bvolt: volt, bamp: ibat, bmsTemp: 27,
    whkm, range: remWh / whkm, err: 0,
    cells: Array.from({ length: 13 }, (_, i) => 3.9 + Math.sin(i + t / 9) * 0.01 - (100 - demoSoc) * 0.004),
    fp: 'Last finger: 3', fpPresent: true,
    target: thr * demoCfg.modes[0][mode - 1].cur,
    perr: 0.4, ierr: 12, derr: -0.1,
  };
}

function demoApi(path, data) {
  return new Promise(resolve => setTimeout(() => {
    if (path === '/api/state') return resolve(demoState());
    if (path === '/api/config') {
      if (data) {
        for (const [k, v] of Object.entries(data)) {
          let m = /^m(\d)_(\d)_(cur|spd|cm|zs)$/.exec(k);
          if (m) { demoCfg.modes[+m[1]][+m[2]][m[3]] = +v; continue; }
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
