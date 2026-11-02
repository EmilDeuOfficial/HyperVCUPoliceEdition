'use strict';
/* Settings app: tabs, live status, drive mode editor, fingerprint and WiFi. */

const MODE_FIELDS = [
  { key: 'cur', label: 'Max current', unit: 'A', type: 'num', min: 0, max: 100, step: 1 },
  { key: 'spd', label: 'Max speed', unit: 'km/h', type: 'num', min: 0, max: 100, step: 1 },
  { key: 'cm', label: 'Current throttle mode', type: 'sw', hint: 'On: the throttle sets the motor current. Off: the throttle sets the target speed.' },
  { key: 'zs', label: 'Zero start', type: 'sw', hint: 'On: the scooter drives away from standstill without a kick.' },
];

let cfg = null;
let activeSet = 0;
let dirty = false;

/* ---------- Tabs ---------- */

function showTab(name) {
  $$('.tab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
  $$('.pane').forEach(p => { p.hidden = p.id !== 'pane-' + name; });
  try { sessionStorage.setItem('tab', name); } catch (e) { /* storage may be blocked */ }
  if (name === 'system') loadWifi();
}

$$('.tab').forEach(t => t.addEventListener('click', () => showTab(t.dataset.tab)));

/* ---------- Drive mode editor ---------- */

function modeCard(set, idx, m) {
  const card = document.createElement('div');
  card.className = 'card mode-card' + (set === 1 ? ' master' : '');
  let html = `<h3>${set === 1 ? 'Master mode' : 'Mode'} ${idx + 1}</h3>`;
  for (const f of MODE_FIELDS) {
    const key = `m${set}_${idx}_${f.key}`;
    const val = m[f.key];
    if (f.type === 'num') {
      html += `<label class="field"><span>${f.label}</span>
        <span class="num"><input type="number" min="${f.min}" max="${f.max}" step="${f.step}" data-key="${key}" value="${val}"><em>${f.unit}</em></span></label>`;
    } else {
      html += `<label class="field"><span>${f.label}</span>
        <span class="switch"><input type="checkbox" data-key="${key}" ${val ? 'checked' : ''}><i></i></span>
        <small>${f.hint}</small></label>`;
    }
  }
  card.innerHTML = html;
  return card;
}

function renderModes() {
  const host = $('#modeCards');
  host.replaceChildren(...cfg.modes[activeSet].map((m, i) => modeCard(activeSet, i, m)));
  $('#set-normal').setAttribute('aria-pressed', String(activeSet === 0));
  $('#set-master').setAttribute('aria-pressed', String(activeSet === 1));
}

function fillStatic() {
  const v = {
    brk_reg: cfg.brake.reg, brk_off: cfg.brake.off, brk_ramp: cfg.brake.ramp,
    pid_p: cfg.pid.p, pid_i: cfg.pid.i, pid_d: cfg.pid.d, pid_ilim: cfg.pid.ilim, pid_ilimneg: cfg.pid.ilimneg,
  };
  for (const [k, val] of Object.entries(v)) {
    const el = $(`[data-key="${k}"]`);
    if (el) el.value = val;
  }
}

$('#set-normal').addEventListener('click', () => { activeSet = 0; renderModes(); });
$('#set-master').addEventListener('click', () => { activeSet = 1; renderModes(); });

function setDirty(d) {
  dirty = d;
  const s = $('#saveState');
  s.textContent = d ? 'Unsaved changes. Applied live, not stored yet.' : 'All changes saved';
  s.classList.toggle('dirty', d);
}

document.addEventListener('change', async e => {
  const el = e.target.closest('[data-key]');
  if (!el) return;
  const value = el.type === 'checkbox' ? (el.checked ? 1 : 0) : el.value;
  if (el.type === 'number' && value === '') return;
  try {
    await api('/api/config', { [el.dataset.key]: value });
    setDirty(true);
  } catch (err) {
    toast('Could not apply the change. Check the connection.', true);
  }
});

$('#save').addEventListener('click', async () => {
  try {
    await api('/api/save', {});
    setDirty(false);
    toast('Saved to flash');
  } catch (err) {
    toast('Saving failed. Check the connection.', true);
  }
});

window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- Fingerprint ---------- */

async function fpAction(action) {
  const slot = $('#fpSlot').value || '0';
  try {
    await api('/api/fp/' + action, { slot });
    toast(action === 'add' ? 'Place the finger on the reader' : action === 'delete' ? 'Finger deleted' : 'All fingers cleared');
  } catch (err) {
    toast('Fingerprint command failed', true);
  }
}

$('#fpAdd').addEventListener('click', () => fpAction('add'));
$('#fpDelete').addEventListener('click', () => fpAction('delete'));

let clearArmed = 0;
$('#fpClear').addEventListener('click', e => {
  const b = e.currentTarget;
  if (!clearArmed) {
    b.classList.add('armed');
    b.textContent = 'Press again to clear all';
    clearArmed = setTimeout(() => { clearArmed = 0; b.classList.remove('armed'); b.textContent = 'Clear all fingers'; }, 3000);
    return;
  }
  clearTimeout(clearArmed);
  clearArmed = 0;
  b.classList.remove('armed');
  b.textContent = 'Clear all fingers';
  fpAction('clear');
});

/* ---------- WiFi and system ---------- */

async function loadWifi() {
  try {
    const w = await api('/api/wifi');
    $('#w-ssid').value = w.ssid;
    $('#w-pass').value = w.pass;
    $('#w-apssid').value = w.apssid;
    $('#w-appass').value = w.appass;
    $('#w-hidden').checked = !!w.hidden;
  } catch (err) {
    toast('Could not load the WiFi settings', true);
  }
}

$('#wifiSave').addEventListener('click', async () => {
  const appass = $('#w-appass').value;
  if (appass.length > 0 && appass.length < 8) {
    toast('The access point password needs at least 8 characters', true);
    return;
  }
  try {
    await api('/api/wifi', {
      ssid: $('#w-ssid').value, pass: $('#w-pass').value,
      apssid: $('#w-apssid').value, appass,
      hidden: $('#w-hidden').checked ? 1 : 0,
    });
    toast('WiFi saved. Restart the VCU to apply it.');
  } catch (err) {
    toast('Saving the WiFi settings failed', true);
  }
});

$('#reboot').addEventListener('click', async () => {
  try { await api('/api/reboot', {}); } catch (err) { /* the connection drops while it restarts */ }
  toast('Restarting. Reconnect in a few seconds.');
});

/* ---------- Live status ---------- */

const yesNo = v => (v ? 'Yes' : 'No');

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function renderState(s) {
  $('#version').textContent = 'v' + s.v;
  setText('s-vesc', s.vesc ? 'Connected' : 'Not connected');
  setText('s-kmh', fmt(s.kmh, 1) + ' km/h');
  setText('s-watt', fmt(s.watt, 0) + ' W');
  setText('s-volt', fmt(s.volt, 1) + ' V');
  setText('s-ibat', fmt(s.ibat, 1) + ' A');
  setText('s-imot', fmt(s.imot, 1) + ' A');
  setText('s-duty', fmt(s.duty * 100, 0) + ' %');
  setText('s-tmot', fmt(s.tmot, 0) + ' °C (warn ' + fmt(s.tmotWarn, 0) + ')');
  setText('s-tfet', fmt(s.tfet, 0) + ' °C (warn ' + fmt(s.tfetWarn, 0) + ')');
  setText('s-fault', String(s.fault));

  setText('s-bms', s.bms ? 'Connected' : 'Not available');
  setText('s-soc', s.bms ? fmt(s.soc, 0) + ' %' : '-');
  setText('s-wh', s.bms ? fmt(s.remWh, 0) + ' Wh' : '-');
  setText('s-whkm', fmt(s.whkm, 1) + ' Wh/km');
  setText('s-range', s.bms ? fmt(s.range, 1) + ' km' : '-');
  setText('s-bvolt', s.bms ? fmt(s.bvolt, 2) + ' V' : '-');
  setText('s-bamp', s.bms ? fmt(s.bamp, 2) + ' A' : '-');
  setText('s-btemp', s.bms ? fmt(s.bmsTemp, 1) + ' °C' : '-');
  $('#cells').replaceChildren(...(s.cells || []).map((c, i) => {
    const el = document.createElement('span');
    el.innerHTML = `<b>${i + 1}</b>${c.toFixed(3)} V`;
    return el;
  }));

  setText('s-conn', s.conn ? 'Connected' : 'No data from display');
  setText('s-mode', s.mode ? String(s.mode) : 'Off');
  setText('s-master', yesNo(s.master));
  setText('s-zero', yesNo(s.zero));
  setText('s-locked', yesNo(s.locked));
  setText('s-thr', fmt(s.thr * 100, 0) + ' %');
  setText('s-brake', s.brake ? 'Pulled' : 'Released');
  const h = Math.floor(s.up / 3600), m = Math.floor((s.up % 3600) / 60);
  setText('s-up', `${h} h ${m} min`);

  setText('s-target', fmt(s.target, 1) + ' A');
  setText('s-perr', fmt(s.perr, 2));
  setText('s-ierr', fmt(s.ierr, 1));
  setText('s-derr', fmt(s.derr, 2));

  setText('fpStatus', s.fpPresent ? s.fp : 'No fingerprint reader connected');
}

function setLink(ok) {
  const c = $('#linkState');
  c.textContent = ok ? 'Connected' : 'No connection';
  c.className = 'chip ' + (ok ? 'ok' : 'warn');
}

async function poll() {
  try {
    renderState(await api('/api/state'));
    setLink(true);
  } catch (err) {
    setLink(false);
  }
  setTimeout(poll, 1000);
}

/* ---------- Start ---------- */

(async function init() {
  if (DEMO) $('#linkState').title = 'Simulated data';
  try {
    cfg = await api('/api/config');
    renderModes();
    fillStatic();
  } catch (err) {
    toast('Could not load the settings. Reload the page.', true);
  }
  let tab = 'status';
  try { tab = sessionStorage.getItem('tab') || 'status'; } catch (e) { /* ignore */ }
  showTab(tab);
  poll();
})();
