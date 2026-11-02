'use strict';
/* Settings app: tabs, live status, drive mode editor, fingerprint, WiFi, language and theme. */

const MODE_FIELDS = [
  { key: 'cur', label: 'maxCurrent', unit: 'A', type: 'num', min: 0, max: 100, step: 1 },
  { key: 'spd', label: 'maxSpeed', unit: 'km/h', type: 'num', min: 0, max: 100, step: 1 },
  { key: 'cm', label: 'currentThrottle', type: 'sw', hint: 'currentThrottleHint' },
  { key: 'zs', label: 'zeroStart', type: 'sw', hint: 'zeroStartHint' },
];

const THEME_COLORS = [['accent', 'colAccent'], ['limit', 'colLimit'], ['bg', 'colBg'], ['panel', 'colPanel'], ['text', 'colText']];

let cfg = null;
let lastState = null;
let linkOk = null;
let activeSet = 0;
let dirty = false;
let theme = loadTheme();

/* ---------- Tabs ---------- */

function showTab(name) {
  $$('.tab').forEach(tab => tab.setAttribute('aria-selected', String(tab.dataset.tab === name)));
  $$('.pane').forEach(p => { p.hidden = p.id !== 'pane-' + name; });
  lsSet('tab', name);
  if (name === 'system') loadWifi();
}

$$('.tab').forEach(tab => tab.addEventListener('click', () => showTab(tab.dataset.tab)));

/* ---------- Drive mode editor ---------- */

function modeCard(set, idx, m) {
  const card = document.createElement('div');
  card.className = 'card mode-card' + (set === 1 ? ' master' : '');
  const title = t(set === 1 ? 'masterModeN' : 'modeN', { n: idx + 1 });
  let html = `<div class="card-head"><h3>${title}</h3>
    <button type="button" class="btn small" data-stock="${idx}" title="${t('stockTitle')}">${t('stock')}</button></div>`;
  for (const f of MODE_FIELDS) {
    const key = `m${set}_${idx}_${f.key}`;
    const val = m[f.key];
    if (f.type === 'num') {
      const isSpeed = f.key === 'spd';
      const shown = isSpeed ? Math.round(toSpeed(val) * 10) / 10 : val;
      const max = isSpeed ? Math.round(toSpeed(f.max)) : f.max;
      const step = isSpeed && units === 'mph' ? 'any' : f.step;
      html += `<label class="field"><span>${t(f.label)}</span>
        <span class="num"><input type="number" min="${f.min}" max="${max}" step="${step}" data-key="${key}"${isSpeed ? ' data-conv="speed"' : ''} value="${shown}"><em>${isSpeed ? speedUnit() : f.unit}</em></span></label>`;
    } else {
      html += `<label class="field"><span>${t(f.label)}</span>
        <span class="switch"><input type="checkbox" data-key="${key}" ${val ? 'checked' : ''}><i></i></span>
        <small>${t(f.hint)}</small></label>`;
    }
  }
  card.innerHTML = html;
  return card;
}

function renderModes() {
  if (!cfg) return;
  $('#modeCards').replaceChildren(...cfg.modes[activeSet].map((m, i) => modeCard(activeSet, i, m)));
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
  s.textContent = t(d ? 'unsavedState' : 'savedState');
  s.classList.toggle('dirty', d);
}

/* Keeps the local copy of the mode settings in sync with what was sent to the VCU. */
function rememberSetting(key, value) {
  const m = /^m(\d)_(\d)_(cur|spd|cm|zs)$/.exec(key);
  if (m && cfg) cfg.modes[+m[1]][+m[2]][m[3]] = Number(value);
}

document.addEventListener('change', async e => {
  const el = e.target.closest('[data-key]');
  if (!el) return;
  let value = el.type === 'checkbox' ? (el.checked ? 1 : 0) : el.value;
  if (el.type === 'number' && value === '') return;
  if (el.dataset.conv === 'speed') value = Math.round(fromSpeed(parseFloat(value)) * 10) / 10; /* the VCU works in km/h */
  try {
    await api('/api/config', { [el.dataset.key]: value });
    rememberSetting(el.dataset.key, value);
    setDirty(true);
  } catch (err) {
    toast(t('applyFail'), true);
  }
});

/* Stock: apply the values of the original controller to one mode. */
document.addEventListener('click', async e => {
  const btn = e.target.closest('[data-stock]');
  if (!btn || !cfg) return;
  const idx = Number(btn.dataset.stock);
  const stock = cfg.stock && cfg.stock[idx];
  if (!stock) return;
  const data = {};
  for (const f of MODE_FIELDS) data[`m${activeSet}_${idx}_${f.key}`] = stock[f.key];
  try {
    await api('/api/config', data);
    for (const [k, v] of Object.entries(data)) rememberSetting(k, v);
    renderModes();
    setDirty(true);
    toast(t('stockDone', { n: idx + 1 }));
  } catch (err) {
    toast(t('applyFail'), true);
  }
});

$('#save').addEventListener('click', async () => {
  try {
    await api('/api/save', {});
    setDirty(false);
    toast(t('savedToast'));
  } catch (err) {
    toast(t('saveFail'), true);
  }
});

window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- Fingerprint ---------- */

async function fpAction(action) {
  const slot = $('#fpSlot').value || '0';
  try {
    await api('/api/fp/' + action, { slot });
    toast(t(action === 'add' ? 'fpAddToast' : action === 'delete' ? 'fpDeleteToast' : 'fpClearToast'));
  } catch (err) {
    toast(t('fpFail'), true);
  }
}

$('#fpAdd').addEventListener('click', () => fpAction('add'));
$('#fpDelete').addEventListener('click', () => fpAction('delete'));

let clearArmed = 0;
function resetClearButton() {
  const b = $('#fpClear');
  b.classList.remove('armed');
  b.textContent = t('fpClear');
}
$('#fpClear').addEventListener('click', e => {
  const b = e.currentTarget;
  if (!clearArmed) {
    b.classList.add('armed');
    b.textContent = t('fpClearConfirm');
    clearArmed = setTimeout(() => { clearArmed = 0; resetClearButton(); }, 3000);
    return;
  }
  clearTimeout(clearArmed);
  clearArmed = 0;
  resetClearButton();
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
    toast(t('wifiLoadFail'), true);
  }
}

$('#wifiSave').addEventListener('click', async () => {
  const appass = $('#w-appass').value;
  if (appass.length > 0 && appass.length < 8) {
    toast(t('wifiPassShort'), true);
    return;
  }
  try {
    await api('/api/wifi', {
      ssid: $('#w-ssid').value, pass: $('#w-pass').value,
      apssid: $('#w-apssid').value, appass,
      hidden: $('#w-hidden').checked ? 1 : 0,
    });
    toast(t('wifiSaved'));
  } catch (err) {
    toast(t('wifiSaveFail'), true);
  }
});

$('#reboot').addEventListener('click', async () => {
  try { await api('/api/reboot', {}); } catch (err) { /* the connection drops while it restarts */ }
  toast(t('rebooting'));
});

async function loadInfo() {
  try {
    const i = await api('/api/info');
    $('#version').textContent = 'v' + i.version;
    $('#fw-version').textContent = i.version;
    $('#fw-edition').textContent = i.edition;
    $('#fw-build').textContent = `${i.build} (${i.date})`;
    $('#fw-upstream').textContent = i.upstream;
  } catch (err) { /* shown as - */ }
}

/* ---------- Language and theme ---------- */

function initLanguage() {
  const sel = $('#lang');
  sel.replaceChildren(...LANGS.map(([code, name]) => {
    const o = document.createElement('option');
    o.value = code;
    o.textContent = name;
    return o;
  }));
  sel.value = currentLang;
  sel.addEventListener('change', () => setLang(sel.value));
}

function initUnits() {
  const sel = $('#units');
  sel.value = units;
  sel.addEventListener('change', () => setUnits(sel.value));
}

const PRESET_NAMES = { police: 'presetPolice', oled: 'presetOled', amber: 'presetAmber', forest: 'presetForest', day: 'presetDay' };

function sameTheme(a, b) {
  return THEME_KEYS.every(k => a[k].toLowerCase() === b[k].toLowerCase());
}

function renderPresets() {
  $('#presets').replaceChildren(...Object.entries(THEME_PRESETS).map(([id, p]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'preset';
    b.setAttribute('aria-pressed', String(sameTheme(theme, p)));
    b.innerHTML = `<span class="dots">${[p.bg, p.panel, p.accent, p.limit].map(c => `<i style="background:${c}"></i>`).join('')}</span>${t(PRESET_NAMES[id])}`;
    b.addEventListener('click', () => { theme = { ...p }; updateTheme(); renderColors(); });
    return b;
  }));
}

function renderColors() {
  $('#colors').replaceChildren(...THEME_COLORS.map(([key, label]) => {
    const row = document.createElement('div');
    row.className = 'color-row';
    row.innerHTML = `<span>${t(label)}</span><code>${theme[key]}</code><input type="color" value="${theme[key]}" aria-label="${t(label)}">`;
    const input = $('input', row);
    input.addEventListener('input', () => {
      theme[key] = input.value;
      $('code', row).textContent = input.value;
      updateTheme();
    });
    return row;
  }));
}

function updateTheme() {
  applyTheme(theme);
  saveTheme(theme);
  renderPresets();
}

$('#themeReset').addEventListener('click', () => { theme = { ...THEME_PRESETS.police }; updateTheme(); renderColors(); });

/* ---------- Dashboard layout ---------- */

let dash = loadDash();

const CHEVRON_UP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 15 6-6 6 6"/></svg>';
const CHEVRON_DOWN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';

function updateDash() {
  saveDash(dash);
  renderDash();
}

function renderCardList(focus) {
  const labels = Object.fromEntries(DASH_TILES);
  $('#cardList').replaceChildren(...dash.order.map((id, i) => {
    const li = document.createElement('li');
    const on = !dash.hidden.includes(id);
    li.className = on ? '' : 'off';
    li.innerHTML = `<span class="name">${t(labels[id])}</span>
      <button type="button" class="move" data-move="${id}:-1" aria-label="${t('moveUp')}" title="${t('moveUp')}" ${i === 0 ? 'disabled' : ''}>${CHEVRON_UP}</button>
      <button type="button" class="move" data-move="${id}:1" aria-label="${t('moveDown')}" title="${t('moveDown')}" ${i === dash.order.length - 1 ? 'disabled' : ''}>${CHEVRON_DOWN}</button>
      <span class="switch"><input type="checkbox" data-card="${id}" aria-label="${t(labels[id])}" ${on ? 'checked' : ''}><i></i></span>`;
    return li;
  }));
  if (focus) {
    const target = $(`[data-move="${focus}"]`);
    if (target && !target.disabled) target.focus();
    else {
      const other = $(`[data-move="${focus.split(':')[0]}:${focus.endsWith(':1') ? -1 : 1}"]`);
      if (other && !other.disabled) other.focus();
    }
  }
}

function renderDash() {
  $$('#dialSize button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.size === dash.dial)));
  $('#dashCols').value = String(dash.cols);
  $('#dashTurn').checked = dash.turn;
}

function buildColsSelect() {
  const sel = $('#dashCols');
  sel.replaceChildren(...[0, 2, 3, 4].map(n => {
    const o = document.createElement('option');
    o.value = String(n);
    o.textContent = n === 0 ? t('colsAuto') : String(n);
    return o;
  }));
  sel.value = String(dash.cols);
}

function initDash() {
  const sel = $('#dashCols');
  buildColsSelect();
  $$('#dialSize button').forEach(b => b.addEventListener('click', () => { dash.dial = b.dataset.size; updateDash(); }));
  sel.addEventListener('change', () => { dash.cols = Number(sel.value); updateDash(); });
  $('#dashTurn').addEventListener('change', e => { dash.turn = e.target.checked; updateDash(); });
  $('#dashReset').addEventListener('click', () => { dash = dashDefault(); updateDash(); renderCardList(); });
  $('#cardList').addEventListener('click', e => {
    const btn = e.target.closest('[data-move]');
    if (!btn || btn.disabled) return;
    const [id, dir] = btn.dataset.move.split(':');
    const i = dash.order.indexOf(id);
    const j = i + Number(dir);
    if (j < 0 || j >= dash.order.length) return;
    [dash.order[i], dash.order[j]] = [dash.order[j], dash.order[i]];
    saveDash(dash);
    renderCardList(btn.dataset.move);
  });
  $('#cardList').addEventListener('change', e => {
    const cb = e.target.closest('[data-card]');
    if (!cb) return;
    dash.hidden = cb.checked ? dash.hidden.filter(id => id !== cb.dataset.card) : [...dash.hidden, cb.dataset.card];
    saveDash(dash);
    renderCardList();
  });
  renderDash();
  renderCardList();
}

/* ---------- Live status ---------- */

const yesNo = v => t(v ? 'yes' : 'no');

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function renderState(s) {
  lastState = s;
  setText('s-vesc', t(s.vesc ? 'connected' : 'notConnected'));
  setText('s-kmh', fmt(toSpeed(s.kmh), 1) + ' ' + speedUnit());
  setText('s-watt', fmt(s.watt, 0) + ' W');
  setText('s-volt', fmt(s.volt, 1) + ' V');
  setText('s-ibat', fmt(s.ibat, 1) + ' A');
  setText('s-imot', fmt(s.imot, 1) + ' A');
  setText('s-duty', fmt(s.duty * 100, 0) + ' %');
  setText('s-tmot', fmt(s.tmot, 0) + ' °C (' + t('warnAt', { n: fmt(s.tmotWarn, 0) }) + ')');
  setText('s-tfet', fmt(s.tfet, 0) + ' °C (' + t('warnAt', { n: fmt(s.tfetWarn, 0) }) + ')');
  setText('s-fault', String(s.fault));

  setText('s-bms', t(s.bms ? 'connected' : 'notAvailable'));
  setText('s-soc', s.bms ? fmt(s.soc, 0) + ' %' : '-');
  setText('s-wh', s.bms ? fmt(s.remWh, 0) + ' Wh' : '-');
  setText('s-whkm', fmt(toCons(s.whkm), 1) + ' ' + consUnit());
  setText('s-range', s.bms ? fmt(toDist(s.range), 1) + ' ' + distUnit() : '-');
  setText('s-bvolt', s.bms ? fmt(s.bvolt, 2) + ' V' : '-');
  setText('s-bamp', s.bms ? fmt(s.bamp, 2) + ' A' : '-');
  setText('s-btemp', s.bms ? fmt(s.bmsTemp, 1) + ' °C' : '-');
  $('#cells').replaceChildren(...(s.cells || []).map((c, i) => {
    const el = document.createElement('span');
    el.innerHTML = `<b>${i + 1}</b>${c.toFixed(3)} V`;
    return el;
  }));

  setText('s-conn', t(s.conn ? 'connected' : 'noDisplayData'));
  setText('s-mode', s.mode ? String(s.mode) : t('off'));
  setText('s-master', yesNo(s.master));
  setText('s-zero', yesNo(s.zero));
  setText('s-locked', yesNo(s.locked));
  setText('s-thr', fmt(s.thr * 100, 0) + ' %');
  setText('s-brake', t(s.brake ? 'pulled' : 'released'));
  setText('s-up', t('uptimeValue', { h: Math.floor(s.up / 3600), m: Math.floor((s.up % 3600) / 60) }));

  setText('s-target', fmt(s.target, 1) + ' A');
  setText('s-perr', fmt(s.perr, 2));
  setText('s-ierr', fmt(s.ierr, 1));
  setText('s-derr', fmt(s.derr, 2));

  setText('fpStatus', s.fpPresent ? fpText(s.fp) : t('fpNone'));
}

function renderLink() {
  const c = $('#linkState');
  if (linkOk === null) { c.textContent = t('linkConnecting'); c.className = 'chip'; return; }
  c.textContent = t(linkOk ? 'linkOk' : 'linkLost');
  c.className = 'chip ' + (linkOk ? 'ok' : 'warn');
}

async function poll() {
  try {
    renderState(await api('/api/state'));
    linkOk = true;
  } catch (err) {
    linkOk = false;
  }
  renderLink();
  setTimeout(poll, 1000);
}

/* A language change redraws everything that was built from text in the script. */
/* A unit change redraws the speed fields and the status values. */
document.addEventListener('unitchange', () => {
  renderModes();
  if (lastState) renderState(lastState);
});

document.addEventListener('langchange', () => {
  renderModes();
  setDirty(dirty);
  renderLink();
  resetClearButton();
  renderPresets();
  renderColors();
  buildColsSelect();
  renderCardList();
  if (lastState) renderState(lastState);
});

/* ---------- Start ---------- */

(async function init() {
  if (DEMO) $('#linkState').title = 'Simulated data';
  initLanguage();
  initUnits();
  initDash();
  renderPresets();
  renderColors();
  loadInfo();
  try {
    cfg = await api('/api/config');
    renderModes();
    fillStatic();
  } catch (err) {
    toast(t('loadFail'), true);
  }
  showTab(lsGet('tab') || 'status');
  poll();
})();
