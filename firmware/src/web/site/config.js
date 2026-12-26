'use strict';
/* Settings app: tabs, live status, drive mode editor, fingerprint, WiFi, language and theme. */

const MODE_FIELDS = [
  { key: 'cur', label: 'maxCurrent', unit: 'A', type: 'num', min: 0, max: 100, step: 1 },
  { key: 'spd', label: 'maxSpeed', unit: 'km/h', type: 'num', min: 0, max: 100, step: 1 },
  { key: 'cm', label: 'currentThrottle', type: 'sw' },
  { key: 'zs', label: 'zeroStart', type: 'sw' },
  { key: 'crv', label: 'throttleCurve', type: 'curve' },
  { key: 'rmp', label: 'throttleRamp', unit: 's', type: 'num', min: 0, max: 5, step: 0.1 },
  { key: 'fw', label: 'fieldWeak', type: 'sw' },
];

/* Plot of the throttle curve: throttle in, power out. The exponent is 2^(curve/100), as in the VCU. */
function curvePath(crv) {
  const exp = Math.pow(2, crv / 100);
  const pts = [];
  /* Many points, closer together near 0 where a sharp curve is steep, so the line stays smooth */
  for (let i = 0; i <= 80; i++) {
    const x = (i / 80) ** 2;
    pts.push(`${(x * 100).toFixed(1)},${(50 - Math.pow(x, exp) * 50).toFixed(1)}`);
  }
  return 'M' + pts.join(' L');
}

/* The part of the slider track that is colored: from the middle (linear) to the knob */
function curveFill(crv) {
  const pos = 50 + Number(crv) / 2;
  return `--a:${Math.min(50, pos)}%;--b:${Math.max(50, pos)}%`;
}

function curveText(crv) {
  if (!crv) return t('curveLinear');
  return t(crv > 0 ? 'curveSoft' : 'curveSharp', { n: Math.abs(crv) });
}

/* The plot and the value text follow the slider while it moves. The setting is sent when it is released. */
document.addEventListener('input', e => {
  const range = e.target.closest('[data-curve]');
  if (!range) return;
  const box = range.closest('.curve-field');
  const crv = Number(range.value);
  $('.curve-plot path.line', box).setAttribute('d', curvePath(crv));
  $('output', box).textContent = curveText(crv);
  range.style.cssText = curveFill(crv);
});

const THEME_COLORS = [['accent', 'colAccent'], ['limit', 'colLimit'], ['bg', 'colBg'], ['panel', 'colPanel'], ['text', 'colText']];

let cfg = null;
let lastState = null;
let linkOk = null;
let activeSet = 0;
let dirty = false;
let theme = loadTheme();
let warn = loadWarn();
let fwVersion = '';

/* ---------- Tabs ---------- */

function showTab(name) {
  closePicker();
  $$('.tab').forEach(tab => tab.setAttribute('aria-selected', String(tab.dataset.tab === name)));
  $$('.pane').forEach(p => { p.hidden = p.id !== 'pane-' + name; });
  lsSet('tab', name);
  if (name === 'system') loadWifi();
  if (name === 'diag') startDiag(); else stopDiag();
}

$$('.tab').forEach(tab => tab.addEventListener('click', () => showTab(tab.dataset.tab)));

/* ---------- Drive mode editor ---------- */

/* The input rows of one profile. prefix is the start of the setting keys, for example m0_1_ or c2_. */
function profileFields(prefix, m) {
  let html = '';
  for (const f of MODE_FIELDS) {
    const key = prefix + f.key;
    const val = m[f.key] ?? 0;
    if (f.type === 'curve') {
      html += `<div class="field curve-field"><span>${t(f.label)}</span><output>${curveText(val)}</output>
        <input type="range" min="-100" max="100" step="5" data-key="${key}" data-curve value="${val}" style="${curveFill(val)}" aria-label="${t(f.label)}">
        <svg class="curve-plot" viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden="true"><path class="diag" d="M0,50 L100,0"/><path class="line" d="${curvePath(val)}"/></svg></div>`;
    } else if (f.type === 'num') {
      const isSpeed = f.key === 'spd';
      const shown = isSpeed ? Math.round(toSpeed(val) * 10) / 10 : val;
      const max = isSpeed ? Math.round(toSpeed(f.max)) : f.max;
      const step = isSpeed && units === 'mph' ? 'any' : f.step;
      html += `<label class="field"><span>${t(f.label)}</span>
        <span class="num"><input type="number" min="${f.min}" max="${max}" step="${step}" data-key="${key}"${isSpeed ? ' data-conv="speed"' : ''} value="${shown}"><em>${isSpeed ? speedUnit() : f.unit}</em></span></label>`;
    } else {
      html += `<label class="field"><span>${t(f.label)}</span>
        <span class="switch"><input type="checkbox" data-key="${key}" ${val ? 'checked' : ''}><i></i></span></label>`;
    }
  }
  return html;
}

function nameField(prefix, name, placeholder, label = 'profileName') {
  return `<label class="text-field"><span>${t(label)}</span>
    <input type="text" maxlength="23" data-key="${prefix}name" value="${esc(name || '')}" placeholder="${esc(placeholder)}"></label>`;
}

function modeCard(set, idx, m) {
  const card = document.createElement('div');
  card.className = 'card mode-card' + (set === 1 ? ' master' : '');
  const fallback = t(set === 1 ? 'masterModeN' : 'modeN', { n: idx + 1 });
  card.innerHTML = `<div class="card-head"><h3>${esc(m.name || fallback)}</h3>
    <button type="button" class="btn small" data-stock="${idx}" title="${t('stockTitle')}">${t('stock')}</button></div>`
    + nameField(`m${set}_${idx}_`, m.name, fallback) + profileFields(`m${set}_${idx}_`, m);
  return card;
}

/* ---------- Shortcut editor ----------
   A shortcut is a list of steps. Every step is an input that is repeated a number of times. */

const STEP_TYPES = [
  [1, 'stepMode'], [2, 'stepMode1'], [3, 'stepMode2'], [4, 'stepMode3'], [5, 'stepLeft'],
  [6, 'stepRight'], [7, 'stepLight'], [8, 'stepBrake'], [9, 'stepWalk'], [10, 'stepThrottle'],
];
const ICON_UP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 15 6-6 6 6"/></svg>';
const ICON_DOWN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
const ICON_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';

const comboDraft = {}; /* shortcuts that are still too short to be saved, by editor id */

function parseCombo(text) {
  return String(text || '').split(',').filter(Boolean).map(p => {
    const [type, count] = p.split(':').map(Number);
    return { type, count };
  });
}
const comboText = steps => steps.map(s => `${s.type}:${s.count}`).join(',');
const comboInputs = steps => steps.reduce((sum, s) => sum + s.count, 0);

function comboSteps(id) {
  if (comboDraft[id]) return comboDraft[id];
  return parseCombo(id === 'master' ? cfg.masterCombo : id === 'police' ? cfg.policeCombo : cfg.custom[id].combo);
}

function comboEditor(id) {
  const steps = comboSteps(id);
  const total = comboInputs(steps);
  const list = steps.map((s, i) => `<li data-i="${i}">
      <select data-step="type" aria-label="${t('comboTitle')}">${STEP_TYPES.map(([v, key]) => `<option value="${v}"${v === s.type ? ' selected' : ''}>${t(key)}</option>`).join('')}</select>
      <input type="number" min="1" max="9" step="1" data-step="count" value="${s.count}" aria-label="${t('stepTimes')}">
      <span class="times">${t('stepTimes')}</span>
      <span class="spacer"></span>
      <button type="button" class="step-btn" data-step-move="-1" title="${t('moveUp')}" aria-label="${t('moveUp')}"${i === 0 ? ' disabled' : ''}>${ICON_UP}</button>
      <button type="button" class="step-btn" data-step-move="1" title="${t('moveDown')}" aria-label="${t('moveDown')}"${i === steps.length - 1 ? ' disabled' : ''}>${ICON_DOWN}</button>
      <button type="button" class="step-btn" data-step-del title="${t('removeStep')}" aria-label="${t('removeStep')}">${ICON_X}</button>
    </li>`).join('');
  let note = '', bad = false;
  if (steps.length === 0) note = t('noSteps');
  else if (total < cfg.comboMinInputs) { note = t('comboTooShort', { n: cfg.comboMinInputs }); bad = true; }
  else if (total > cfg.comboMaxInputs) { note = t('comboTooLong', { n: cfg.comboMaxInputs }); bad = true; }
  return `<div class="combo-editor" data-combo-id="${id}">
    <ol class="steps">${list}</ol>
    <p class="combo-note${bad ? ' bad' : ''}">${note}</p>
    <button type="button" class="btn small" data-step-add${steps.length >= cfg.maxSteps ? ' disabled' : ''}>${t('addStep')}</button>
  </div>`;
}

/* Saves a shortcut once it is valid (or empty). Shorter ones stay as a draft while the rider keeps adding steps. */
async function commitCombo(id, steps) {
  comboDraft[id] = steps;
  const total = comboInputs(steps);
  if (steps.length && (total < cfg.comboMinInputs || total > cfg.comboMaxInputs)) { renderModes(); return; }
  const text = comboText(steps);
  try {
    await api('/api/config', { [id === 'master' ? 'master_combo' : id === 'police' ? 'police_combo' : `c${id}_combo`]: text });
    if (id === 'master') cfg.masterCombo = text; else if (id === 'police') cfg.policeCombo = text; else cfg.custom[id].combo = text;
    setDirty(true);
  } catch (err) {
    toast(t(err.status === 409 ? 'comboUsed' : 'applyFail'), true);
  }
  delete comboDraft[id];
  renderModes();
}

/* 'master', 'police' or the number of an own profile */
const comboId = editor => (/^\d+$/.test(editor.dataset.comboId) ? Number(editor.dataset.comboId) : editor.dataset.comboId);

function stepsFromDom(editor) {
  return $$('li', editor).map(li => ({
    type: Number($('[data-step="type"]', li).value),
    count: Math.max(1, Math.min(9, Math.round(Number($('[data-step="count"]', li).value) || 1))),
  }));
}

document.addEventListener('change', e => {
  const editor = e.target.closest('[data-combo-id]');
  if (!editor || !e.target.closest('[data-step]')) return;
  commitCombo(comboId(editor), stepsFromDom(editor));
});

document.addEventListener('click', e => {
  const editor = e.target.closest('[data-combo-id]');
  if (!editor) return;
  const id = comboId(editor);
  const steps = stepsFromDom(editor);
  if (e.target.closest('[data-step-add]')) {
    steps.push({ type: 5, count: 1 });
  } else if (e.target.closest('[data-step-del]')) {
    steps.splice(Number(e.target.closest('li').dataset.i), 1);
  } else if (e.target.closest('[data-step-move]')) {
    const i = Number(e.target.closest('li').dataset.i);
    const j = i + Number(e.target.closest('[data-step-move]').dataset.stepMove);
    if (j < 0 || j >= steps.length) return;
    [steps[i], steps[j]] = [steps[j], steps[i]];
  } else {
    return;
  }
  commitCombo(id, steps);
});

const customGear = []; /* the gear that is shown in the card of each own profile */

/* A new or empty own profile: 3 gears with the default values */
const emptyCustom = () => ({ en: 0, name: '', combo: '', gears: [0, 1, 2].map(() => ({ cur: 20, spd: 15, cm: 0, zs: 0, crv: 0, rmp: 0, name: '' })) });

function customCard(n, p) {
  const card = document.createElement('div');
  card.className = 'card mode-card custom';
  const fallback = t('profileDefault', { n: n + 1 });
  const g = customGear[n] || 0;
  const gearFallback = i => t('modeN', { n: i + 1 });
  const seg = `<div class="seg gear-seg" role="group">${p.gears.map((gr, i) =>
    `<button type="button" data-gear="${n}:${i}" aria-pressed="${i === g}">${esc(gr.name || gearFallback(i))}</button>`).join('')}</div>`;
  card.innerHTML = `<div class="card-head"><h3>${esc(p.name || fallback)}</h3>
    <button type="button" class="btn small danger" data-del="${n}">${t('deleteProfile')}</button></div>`
    + nameField(`c${n}_`, p.name, fallback)
    + seg
    + nameField(`c${n}_${g}_`, p.gears[g].name, gearFallback(g), 'gearName') + profileFields(`c${n}_${g}_`, p.gears[g])
    + `<div class="combo-title">${t('comboTitle')}</div>` + comboEditor(n);
  return card;
}

document.addEventListener('click', e => {
  const btn = e.target.closest('[data-gear]');
  if (!btn || !cfg) return;
  const [n, g] = btn.dataset.gear.split(':').map(Number);
  customGear[n] = g;
  renderModes();
});

/* ---------- Names of the three profile groups ----------
   The buttons above the profile cards (Normal, Master, My profiles) can be renamed. The names apply to this device. */

const GROUP_KEYS = ['setNormal', 'setMaster', 'setCustom'];
const GROUP_IDS = ['set-normal', 'set-master', 'set-custom'];
let groupOpen = false;

function loadGroups() {
  let s = [];
  try { s = JSON.parse(lsGet('groups') || '[]'); } catch (e) { /* use the default names */ }
  return GROUP_KEYS.map((_, i) => (Array.isArray(s) && typeof s[i] === 'string' ? s[i].replace(/[\u0000-\u001f]/g, '').trim().slice(0, 20) : ''));
}
let groupNames = loadGroups();
const groupName = i => groupNames[i] || t(GROUP_KEYS[i]);

function renderGroups() {
  GROUP_IDS.forEach((id, i) => {
    $('#' + id).textContent = groupName(i);
    $('#groupLbl' + i).textContent = t(GROUP_KEYS[i]);
    const input = $(`[data-group="${i}"]`);
    input.placeholder = t(GROUP_KEYS[i]);
    if (document.activeElement !== input) input.value = groupNames[i];
  });
  $('#groupCard').hidden = !groupOpen;
  $('#groupEdit').textContent = t(groupOpen ? 'groupRenameDone' : 'groupRename');
  $('#groupEdit').setAttribute('aria-expanded', String(groupOpen));
}

$('#groupEdit').addEventListener('click', () => { groupOpen = !groupOpen; renderGroups(); });
document.addEventListener('input', e => {
  const input = e.target.closest('[data-group]');
  if (!input) return;
  groupNames[Number(input.dataset.group)] = input.value.trim().slice(0, 20);
  lsSet('groups', JSON.stringify(groupNames));
  GROUP_IDS.forEach((id, i) => { $('#' + id).textContent = groupName(i); });
});

function renderModes() {
  if (!cfg) return;
  const custom = activeSet === 2;
  const host = $('#modeCards');
  if (custom) host.replaceChildren(...cfg.custom.map((p, n) => (p.en ? customCard(n, p) : null)).filter(Boolean));
  else host.replaceChildren(...cfg.modes[activeSet].map((m, i) => modeCard(activeSet, i, m)));
  if (activeSet === 0) {
    const card = document.createElement('div');
    card.className = 'card mode-card combo-card';
    card.innerHTML = `<h3>${t('policeTitle')}</h3><p>${t('policeHint')}</p>` + comboEditor('police');
    host.appendChild(card);
  }
  if (activeSet === 1) {
    const card = document.createElement('div');
    card.className = 'card mode-card master combo-card';
    card.innerHTML = `<h3>${t('masterComboTitle')}</h3>` + comboEditor('master');
    host.appendChild(card);
  }
  $('#comboGapCard').hidden = activeSet === 0;
  $('#comboGap').value = (cfg.comboGap / 1000).toFixed(1);
  const used = cfg.custom.filter(p => p.en).length;
  $('#customBar').hidden = !custom;
  $('#noProfiles').hidden = !(custom && used === 0);
  $('#addProfile').disabled = used >= cfg.custom.length;
  $('#set-normal').setAttribute('aria-pressed', String(activeSet === 0));
  $('#set-master').setAttribute('aria-pressed', String(activeSet === 1));
  $('#set-custom').setAttribute('aria-pressed', String(activeSet === 2));
  renderGroups();
  renderFmap();
}

function fillStatic() {
  const v = {
    brk_reg: cfg.brake.reg, brk_off: cfg.brake.off, brk_ramp: cfg.brake.ramp,
    pid_p: cfg.pid.p, pid_i: cfg.pid.i, pid_d: cfg.pid.d, pid_ilim: cfg.pid.ilim, pid_ilimneg: cfg.pid.ilimneg,
  };
  Object.assign(v, { alarm_en: cfg.alarm.en, alarm_spd: cfg.alarm.spd, alarm_dur: cfg.alarm.dur });
  Object.assign(v, {
    valet_on: cfg.valet.on, valet_spd: cfg.valet.spd, valet_cur: cfg.valet.cur,
    cruise_en: cfg.cruise.en, cruise_hold: cfg.cruise.hold, cruise_min: cfg.cruise.min,
  });
  for (const [k, val] of Object.entries(v)) {
    const el = $(`[data-key="${k}"]`);
    if (!el) continue;
    if (el.type === 'checkbox') el.checked = !!val;
    else el.value = el.dataset.conv === 'speed' ? Math.round(toSpeed(val) * 10) / 10 : val; /* the VCU works in km/h */
  }
}

$('#set-normal').addEventListener('click', () => { activeSet = 0; renderModes(); });
$('#set-master').addEventListener('click', () => { activeSet = 1; renderModes(); });
$('#set-custom').addEventListener('click', () => { activeSet = 2; renderModes(); });

function setDirty(d) {
  dirty = d;
  const s = $('#saveState');
  s.textContent = t(d ? 'unsavedState' : 'savedState');
  s.classList.toggle('dirty', d);
  document.body.classList.toggle('dirty', d); /* the save bar only shows while there is something to save */
}

/* Keeps the local copy of the mode settings in sync with what was sent to the VCU. */
function rememberSetting(key, value) {
  if (!cfg) return;
  let m = /^m(\d)_(\d)_(cur|spd|cm|zs|name|crv|rmp|fw)$/.exec(key);
  if (m) { cfg.modes[+m[1]][+m[2]][m[3]] = m[3] === 'name' ? String(value) : Number(value); return; }
  m = /^alarm_(en|spd|dur)$/.exec(key);
  if (m) { cfg.alarm[m[1]] = Number(value); return; }
  m = /^valet_(on|spd|cur)$/.exec(key);
  if (m) { cfg.valet[m[1]] = Number(value); return; }
  m = /^cruise_(en|hold|min)$/.exec(key);
  if (m) { cfg.cruise[m[1]] = Number(value); return; }
  m = /^c(\d)_(\d)_(cur|spd|cm|zs|name|crv|rmp|fw)$/.exec(key);
  if (m) { cfg.custom[+m[1]].gears[+m[2]][m[3]] = m[3] === 'name' ? String(value) : Number(value); return; }
  m = /^c(\d)_name$/.exec(key);
  if (m) { cfg.custom[+m[1]].name = String(value); return; }
  m = /^pid_(p|i|d|ilim|ilimneg)$/.exec(key);
  if (m) { cfg.pid[m[1]] = Number(value); return; }
  m = /^brk_(reg|off|ramp)$/.exec(key);
  if (m) cfg.brake[m[1]] = Number(value);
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
    if (/name$/.test(el.dataset.key)) renderModes(); /* the card title shows the name */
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

$('#comboGap').addEventListener('change', async e => {
  const s = Math.max(0.3, Math.min(3, Number(e.target.value) || 1.5));
  try {
    await api('/api/config', { combo_gap: Math.round(s * 1000) });
    cfg.comboGap = Math.round(s * 1000);
    setDirty(true);
  } catch (err) {
    toast(t('applyFail'), true);
  }
  e.target.value = (cfg.comboGap / 1000).toFixed(1);
});

/* Add and delete custom profiles. */
$('#addProfile').addEventListener('click', async () => {
  const n = cfg.custom.findIndex(p => !p.en);
  if (n < 0) { toast(t('profilesFull'), true); return; }
  try {
    await api('/api/config', { [`c${n}_en`]: 1 }); /* the VCU starts the 3 gears with 20 A and 15 km/h */
    cfg.custom[n] = { ...emptyCustom(), en: 1 };
    customGear[n] = 0;
    setDirty(true);
    renderModes();
    toast(t('profileAdded'));
  } catch (err) {
    toast(t('applyFail'), true);
  }
});

document.addEventListener('click', async e => {
  const btn = e.target.closest('[data-del]');
  if (!btn || !cfg) return;
  const n = Number(btn.dataset.del);
  try {
    await api('/api/config', { [`c${n}_en`]: 0 });
    cfg.custom[n] = emptyCustom();
    cfg.fmap = (fmapParse(cfg.fmap) || []).filter(r => r.p !== n).map(r => `${r.id}:${r.p}`).join(','); /* the VCU drops the rules of a deleted profile */
    setDirty(true);
    renderModes();
    toast(t('profileDeleted'));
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
    fwVersion = i.version;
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
  closePicker();
  $('#colors').replaceChildren(...THEME_COLORS.map(([key, label]) => {
    const row = document.createElement('div');
    row.className = 'color-row';
    row.innerHTML = `<span>${t(label)}</span><code>${theme[key]}</code><button type="button" class="swatch" data-color="${key}" style="--c:${theme[key]}" aria-label="${t(label)}" aria-haspopup="dialog"></button>`;
    return row;
  }));
}

/* ---------- Color picker ----------
   One small panel for all colors: a field for saturation and brightness, a hue bar and the hex value. */

let picker = null;
let pick = null; /* { key, h, s, v, swatch } of the color that is open */

function hexToHsv(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let h = 0;
  if (d) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: max ? d / max : 0, v: max };
}

function hsvToHex(h, s, v) {
  const f = n => {
    const k = (n + h / 60) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0');
  };
  return '#' + f(5) + f(3) + f(1);
}

function buildPicker() {
  picker = document.createElement('div');
  picker.className = 'picker';
  picker.hidden = true;
  picker.setAttribute('role', 'dialog');
  picker.innerHTML = `<div class="picker-area" tabindex="0"><i></i></div>
    <input type="range" class="picker-hue" min="0" max="360" step="1" aria-label="Hue">
    <div class="picker-foot"><span class="picker-now"></span><input type="text" class="picker-hex" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Hex"></div>`;
  document.body.appendChild(picker);
  const area = $('.picker-area', picker);
  const move = e => {
    const r = area.getBoundingClientRect();
    pick.s = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    pick.v = 1 - Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    applyPick();
  };
  area.addEventListener('pointerdown', e => { area.setPointerCapture(e.pointerId); move(e); });
  area.addEventListener('pointermove', e => { if (area.hasPointerCapture(e.pointerId)) move(e); });
  area.addEventListener('keydown', e => {
    const step = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, 0.02], ArrowDown: [0, -0.02] }[e.key];
    if (!step) return;
    e.preventDefault();
    pick.s = Math.max(0, Math.min(1, pick.s + step[0]));
    pick.v = Math.max(0, Math.min(1, pick.v + step[1]));
    applyPick();
  });
  $('.picker-hue', picker).addEventListener('input', e => { pick.h = Number(e.target.value); applyPick(); });
  $('.picker-hex', picker).addEventListener('input', e => {
    const hex = '#' + e.target.value.replace('#', '').toLowerCase();
    if (!/^#[0-9a-f]{6}$/.test(hex)) return;
    Object.assign(pick, hexToHsv(hex));
    applyPick(true);
  });
}

/* Shows the color in the panel and applies it. keepText leaves the hex field alone while it is typed in. */
function applyPick(keepText) {
  const hex = hsvToHex(pick.h, pick.s, pick.v);
  paintPick(hex, keepText);
  theme[pick.key] = hex;
  pick.swatch.style.setProperty('--c', hex);
  pick.swatch.parentElement.querySelector('code').textContent = hex;
  updateTheme();
}

function paintPick(hex, keepText) {
  const area = $('.picker-area', picker);
  area.style.setProperty('--hue', pick.h);
  const dot = area.firstElementChild;
  dot.style.left = (pick.s * 100) + '%';
  dot.style.top = ((1 - pick.v) * 100) + '%';
  dot.style.background = hex;
  $('.picker-hue', picker).value = Math.round(pick.h);
  $('.picker-now', picker).style.background = hex;
  if (!keepText) $('.picker-hex', picker).value = hex;
}

function openPicker(swatch) {
  if (!picker) buildPicker();
  const key = swatch.dataset.color;
  pick = { key, swatch, ...hexToHsv(theme[key]) };
  picker.hidden = false;
  paintPick(theme[key]);
  /* Below the swatch, or above it when there is not enough room. Never outside the screen. */
  const r = swatch.getBoundingClientRect(), w = picker.offsetWidth, h = picker.offsetHeight;
  const below = r.bottom + 8 + h <= window.innerHeight || r.top < h + 8;
  picker.style.left = (Math.max(8, Math.min(r.right - w, document.documentElement.clientWidth - w - 8)) + window.scrollX) + 'px';
  picker.style.top = ((below ? r.bottom + 8 : r.top - h - 8) + window.scrollY) + 'px';
  picker.style.transformOrigin = (below ? 'top' : 'bottom') + ' right';
}

function closePicker() {
  if (picker) picker.hidden = true;
  pick = null;
}

document.addEventListener('pointerdown', e => {
  if (pick && !picker.contains(e.target) && !e.target.closest('[data-color]')) closePicker();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && pick) { pick.swatch.focus(); closePicker(); }
});
$('#colors').addEventListener('click', e => {
  const swatch = e.target.closest('[data-color]');
  if (!swatch) return;
  if (pick && pick.swatch === swatch) closePicker(); else openPicker(swatch);
});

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
  const info = Object.fromEntries(DASH_TILES.map(([id, key, extras]) => [id, { key, extras }]));
  $('#cardList').replaceChildren(...dash.order.map((id, i) => {
    const li = document.createElement('li');
    const on = !dash.hidden.includes(id);
    const { key, extras } = info[id];
    li.className = on ? '' : 'off';
    let extra = '';
    if (extras.sub) extra += `<label class="mini"><span class="switch"><input type="checkbox" data-extra="sub:${id}" ${dash.hideSub.includes(id) ? '' : 'checked'}><i></i></span>${t('cardDetails')}</label>`;
    if (extras.bar) extra += `<label class="mini"><span class="switch"><input type="checkbox" data-extra="bar:${id}" ${dash.hideBar.includes(id) ? '' : 'checked'}><i></i></span>${t('cardBar')}</label>`;
    li.innerHTML = `<span class="name">${t(key)}</span>
      <button type="button" class="move" data-move="${id}:-1" aria-label="${t('moveUp')}" title="${t('moveUp')}" ${i === 0 ? 'disabled' : ''}>${CHEVRON_UP}</button>
      <button type="button" class="move" data-move="${id}:1" aria-label="${t('moveDown')}" title="${t('moveDown')}" ${i === dash.order.length - 1 ? 'disabled' : ''}>${CHEVRON_DOWN}</button>
      <span class="switch"><input type="checkbox" data-card="${id}" aria-label="${t(key)}" ${on ? 'checked' : ''}><i></i></span>
      ${extra ? `<div class="extras">${extra}</div>` : ''}`;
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

/* ---------- Screen of the Joyor display ---------- */

let dispIsOff = false;
$('#dispToggle').addEventListener('click', async () => {
  try {
    await api('/api/config', { display_off: dispIsOff ? 0 : 1 });
    dispIsOff = !dispIsOff;
    $('#dispToggle').textContent = t(dispIsOff ? 'dispTurnOn' : 'dispTurnOff');
    setText('s-disp', t(dispIsOff ? 'off' : 'dispStateOn'));
    toast(t(dispIsOff ? 'dispOffToast' : 'dispOnToast'));
  } catch (err) {
    toast(t('applyFail'), true);
  }
});

/* ---------- Values of the speedometer ---------- */

function renderDialViews() {
  const sel = $('#dialViewSelect');
  sel.replaceChildren(...DIAL_VIEWS.map(([id, key]) => {
    const o = document.createElement('option');
    o.value = id;
    o.textContent = t(key);
    return o;
  }));
  sel.value = dash.dialView;
}

$('#dialViewSelect').addEventListener('change', e => {
  dash.dialView = e.target.value;
  updateDash();
});

function renderDash() {
  renderDialViews();
  $$('#dialSize button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.size === dash.dial)));
  $('#dashCols').value = String(dash.cols);
  $('#dashTurn').checked = dash.turn;
  $('#dashTicks').checked = dash.ticks;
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
  $('#dashTicks').addEventListener('change', e => { dash.ticks = e.target.checked; updateDash(); });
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
    const ex = e.target.closest('[data-extra]');
    if (ex) {
      const [kind, id] = ex.dataset.extra.split(':');
      const list = kind === 'sub' ? 'hideSub' : 'hideBar';
      dash[list] = ex.checked ? dash[list].filter(x => x !== id) : [...dash[list], id];
      saveDash(dash);
      return;
    }
    const cb = e.target.closest('[data-card]');
    if (!cb) return;
    dash.hidden = cb.checked ? dash.hidden.filter(id => id !== cb.dataset.card) : [...dash.hidden, cb.dataset.card];
    saveDash(dash);
    renderCardList();
  });
  renderDash();
  renderCardList();
}

/* ---------- Warnings ---------- */

const roundTo = (v, digits) => Math.round(v * 10 ** digits) / 10 ** digits;

function renderWarnRules() {
  $('#warnOn').checked = warn.on;
  $('#warnVib').checked = warn.vib;
  $('#warnSnd').checked = warn.snd;
  $('#warnRules').replaceChildren(...WARN_RULES.map(r => {
    const rule = warn.rules[r.id];
    const li = document.createElement('li');
    li.className = rule.on ? '' : 'off';
    const isDist = r.unit === 'dist';
    let num = '';
    if (!r.flag) {
      const digits = isDist ? 1 : 2;
      num = `<span class="num"><input type="number" data-warn-v="${r.id}" aria-label="${t('wl_' + r.id)}"
        min="${roundTo(isDist ? toDist(r.min) : r.min, digits)}" max="${roundTo(isDist ? toDist(r.max) : r.max, digits)}"
        step="${isDist ? 0.1 : r.step}" value="${roundTo(isDist ? toDist(rule.v) : rule.v, digits)}"><em>${isDist ? distUnit() : r.unit}</em></span>`;
    }
    li.innerHTML = `<span class="name">${t('wl_' + r.id)}</span>${num}
      <span class="switch"><input type="checkbox" data-warn-on="${r.id}" aria-label="${t('wl_' + r.id)}" ${rule.on ? 'checked' : ''}><i></i></span>`;
    return li;
  }));
}

function initWarnings() {
  const top = { warnOn: 'on', warnVib: 'vib', warnSnd: 'snd' };
  for (const [id, key] of Object.entries(top)) {
    $('#' + id).addEventListener('change', e => { warn[key] = e.target.checked; saveWarn(warn); });
  }
  $('#warnRules').addEventListener('change', e => {
    const sw = e.target.closest('[data-warn-on]');
    if (sw) {
      warn.rules[sw.dataset.warnOn].on = sw.checked;
      sw.closest('li').classList.toggle('off', !sw.checked);
      saveWarn(warn);
      return;
    }
    const input = e.target.closest('[data-warn-v]');
    if (!input) return;
    const r = WARN_RULES.find(x => x.id === input.dataset.warnV);
    const typed = parseFloat(input.value);
    if (Number.isFinite(typed)) {
      const km = r.unit === 'dist' ? fromSpeed(typed) : typed; /* distances are stored in km */
      warn.rules[r.id].v = Math.min(r.max, Math.max(r.min, km));
      saveWarn(warn);
    }
    const v = warn.rules[r.id].v;
    input.value = roundTo(r.unit === 'dist' ? toDist(v) : v, r.unit === 'dist' ? 1 : 2);
  });
  $('#warnReset').addEventListener('click', () => { warn = warnDefault(); saveWarn(warn); renderWarnRules(); });
  renderWarnRules();
}

/* ---------- Trip ---------- */

let tripArmed = 0;
function resetTripButton() {
  clearTimeout(tripArmed);
  tripArmed = 0;
  const b = $('#tripReset');
  b.classList.remove('armed');
  b.textContent = t('tripReset');
}

$('#tripReset').addEventListener('click', async () => {
  if (!tripArmed) {
    $('#tripReset').classList.add('armed');
    $('#tripReset').textContent = t('tripResetConfirm');
    tripArmed = setTimeout(resetTripButton, 3000);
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

/* The Apply button turns green (like the other main buttons) as soon as the number differs from the current odometer */
let odoShown = '';
function markOdoChanged() {
  const v = $('#odoInput').value;
  const n = parseFloat(v);
  $('#odoSave').classList.toggle('primary', v !== odoShown && Number.isFinite(n) && n >= 0);
}
$('#odoInput').addEventListener('input', markOdoChanged);

$('#odoSave').addEventListener('click', async () => {
  const shown = parseFloat($('#odoInput').value);
  if (!Number.isFinite(shown) || shown < 0) return;
  try {
    await api('/api/odo', { km: fromSpeed(shown).toFixed(2) }); /* the VCU counts in km */
    odoShown = $('#odoInput').value;
    markOdoChanged();
    odoWanted = fromSpeed(shown); /* set only after the shortcut on the scooter */
    $('#odoLeft').textContent = '';
    $('#odoConfirm').hidden = false;
  } catch (err) {
    toast(t('applyFail'), true);
  }
});

/* The panel stays until the value was confirmed on the scooter, cancelled or has expired */
let odoWanted = null;
let odoSeen = false; /* the VCU has reported the waiting value */
function renderOdoConfirm(s) {
  const waiting = s.odoPend >= 0;
  if (waiting) {
    odoSeen = true;
    if (odoWanted === null) odoWanted = s.odoPend;
    $('#odoLeft').textContent = s.odoLeft + ' s';
  } else if (odoSeen) {
    toast(t(Math.abs(s.odo - odoWanted) < 1 ? 'odoDone' : 'odoExpired'), Math.abs(s.odo - odoWanted) >= 1);
    odoWanted = null;
    odoSeen = false;
  }
  $('#odoConfirm').hidden = !waiting && odoWanted === null;
}
$('#odoCancel').addEventListener('click', async () => {
  try {
    await api('/api/odo', { km: -1 });
    odoWanted = null;
    odoSeen = false;
    $('#odoConfirm').hidden = true;
  } catch (err) {
    toast(t('applyFail'), true);
  }
});

/* ---------- Backup ----------
   One file with the settings of the VCU (as sent by /api/config) and the settings of this app. WiFi data stays out of it. */

const BACKUP_APP = 'hyper-vcu-police-edition';
const BACKUP_MAX_BYTES = 200 * 1024;

function buildBackup() {
  const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k]]));
  return {
    app: BACKUP_APP,
    version: $('#fw-version').textContent,
    created: new Date().toISOString(),
    vcu: {
      modes: cfg.modes.map(set => set.map(m => pick(m, ['cur', 'spd', 'cm', 'zs', 'crv', 'rmp', 'fw', 'name']))),
      custom: cfg.custom.map(p => ({ ...pick(p, ['en', 'name', 'combo']), gears: p.gears.map(g => pick(g, ['cur', 'spd', 'cm', 'zs', 'crv', 'rmp', 'fw', 'name'])) })),
      alarm: pick(cfg.alarm, ['en', 'spd', 'dur']),
      valet: pick(cfg.valet, ['spd', 'cur']), /* whether valet mode is on is not part of a backup */
      cruise: pick(cfg.cruise, ['en', 'hold', 'min']),
      fmap: cfg.fmap,
      masterCombo: cfg.masterCombo,
      policeCombo: cfg.policeCombo,
      comboGap: cfg.comboGap,
      pid: pick(cfg.pid, ['p', 'i', 'd']),
      brake: pick(cfg.brake, ['reg', 'off', 'ramp']),
    },
    web: { theme: loadTheme(), units, lang: currentLang, dash: loadDash(), warn: loadWarn(), groups: groupNames },
  };
}

function exportBackup() {
  if (!cfg) { toast(t('loadFail'), true); return; }
  const blob = new Blob([JSON.stringify(buildBackup(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `hyper-vcu-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(t('backupExported'));
}

const isCombo = x => typeof x === 'string' && /^(\d+:\d+)(,\d+:\d+)*$/.test(x);

/* Turns the VCU part of a backup into the settings the VCU accepts. Values that do not fit are left out. */
function backupToParams(v) {
  const body = {};
  const num = (key, x, lo, hi) => { const n = Number(x); if (x !== '' && x !== null && Number.isFinite(n)) body[key] = Math.min(hi, Math.max(lo, n)); };
  const flag = (key, x) => { body[key] = x ? 1 : 0; };
  const name = (key, x) => { body[key] = typeof x === 'string' ? x.slice(0, 23) : ''; };
  const fields = (prefix, m) => {
    num(prefix + 'cur', m.cur, 0, 100);
    num(prefix + 'spd', m.spd, 0, 100);
    flag(prefix + 'cm', m.cm);
    flag(prefix + 'zs', m.zs);
    num(prefix + 'crv', m.crv, -100, 100);
    num(prefix + 'rmp', m.rmp, 0, 5);
    if (m.fw !== undefined) flag(prefix + 'fw', m.fw); /* backups of older versions have no such value */
    name(prefix + 'name', m.name);
  };
  (Array.isArray(v.modes) ? v.modes : []).slice(0, 2).forEach((set, si) => {
    (Array.isArray(set) ? set : []).slice(0, 3).forEach((m, i) => { if (m && typeof m === 'object') fields(`m${si}_${i}_`, m); });
  });
  const slots = cfg.custom.length;
  const combos = {};
  (Array.isArray(v.custom) ? v.custom : []).slice(0, slots).forEach((p, n) => {
    if (!p || typeof p !== 'object') return;
    flag(`c${n}_en`, p.en);
    if (p.en) {
      name(`c${n}_name`, p.name);
      /* Backups of version 1.3 and older have one set of values per profile: it is used for all 3 gears */
      for (let g = 0; g < 3; g++) {
        const src = Array.isArray(p.gears) ? p.gears[g] : p;
        if (src && typeof src === 'object') fields(`c${n}_${g}_`, src);
      }
      if (isCombo(p.combo)) combos[`c${n}_combo`] = p.combo;
    }
  });
  if (v.pid) { num('pid_p', v.pid.p, 0, 2000); num('pid_i', v.pid.i, 0, 2000); num('pid_d', v.pid.d, 0, 2000); }
  if (v.brake) { num('brk_reg', v.brake.reg, 0, 150); num('brk_off', v.brake.off, 0, 150); num('brk_ramp', v.brake.ramp, 0, 250); }
  num('combo_gap', v.comboGap, 300, 3000);
  if (v.alarm && typeof v.alarm === 'object') {
    flag('alarm_en', v.alarm.en);
    num('alarm_spd', v.alarm.spd, 0.3, 10);
    num('alarm_dur', v.alarm.dur, 5, 300);
  }
  if (v.valet && typeof v.valet === 'object') {
    num('valet_spd', v.valet.spd, 3, 40);
    num('valet_cur', v.valet.cur, 3, 100);
  }
  if (v.cruise && typeof v.cruise === 'object') {
    flag('cruise_en', v.cruise.en);
    num('cruise_hold', v.cruise.hold, 1.5, 10);
    num('cruise_min', v.cruise.min, 5, 30);
  }
  /* Finger rules come last: they refer to the profiles above */
  if (typeof v.fmap === 'string' && fmapParse(v.fmap, slots)) body.fmap = v.fmap;
  if (isCombo(v.masterCombo) || v.masterCombo === '') combos.master_combo = v.masterCombo;
  if (isCombo(v.policeCombo) || v.policeCombo === '') combos.police_combo = v.policeCombo;
  return { body, combos };
}

function normalizeCfg(c) {
  c.custom = c.custom || [];
  c.masterCombo = c.masterCombo || '';
  c.policeCombo = c.policeCombo || '';
  c.comboGap = c.comboGap || 1500;
  c.comboMinInputs = c.comboMinInputs || 3;
  c.comboMaxInputs = c.comboMaxInputs || 12;
  c.maxSteps = c.maxSteps || 6;
  c.alarm = c.alarm || { en: 1, spd: 0.5, dur: 15 };
  c.valet = c.valet || { on: 0, spd: 15, cur: 25 };
  c.cruise = c.cruise || { en: 0, hold: 3, min: 8 };
  c.fmap = c.fmap || '';
  return c;
}

async function importBackup(file) {
  if (file.size > BACKUP_MAX_BYTES) { toast(t('backupInvalid'), true); return; }
  let data;
  try { data = JSON.parse(await file.text()); } catch (err) { data = null; }
  if (!data || data.app !== BACKUP_APP || !data.vcu || typeof data.vcu !== 'object') { toast(t('backupInvalid'), true); return; }
  if (!cfg) { toast(t('loadFail'), true); return; }
  const { body, combos } = backupToParams(data.vcu);
  try {
    /* Free all shortcuts first, so a backup that swaps two of them does not clash with the current ones */
    const clear = { master_combo: '', police_combo: '' };
    cfg.custom.forEach((_, n) => { clear[`c${n}_combo`] = ''; });
    await api('/api/config', clear);
    if (Object.keys(body).length) await api('/api/config', body);
    if (Object.keys(combos).length) await api('/api/config', combos);
  } catch (err) {
    toast(t(err.status === 409 ? 'comboUsed' : 'applyFail'), true);
    try { cfg = normalizeCfg(await api('/api/config')); renderModes(); fillStatic(); } catch (e) { /* keep the old view */ }
    return;
  }
  /* The settings of this app go through the same loaders as always, which check every value */
  const w = data.web && typeof data.web === 'object' ? data.web : {};
  if (w.theme) { lsSet('theme', JSON.stringify(w.theme)); theme = loadTheme(); updateTheme(); renderColors(); }
  if (w.dash) { lsSet('dash', JSON.stringify(w.dash)); dash = loadDash(); saveDash(dash); renderDash(); renderCardList(); }
  if (w.warn) { lsSet('warn', JSON.stringify(w.warn)); warn = loadWarn(); saveWarn(warn); renderWarnRules(); }
  if (Array.isArray(w.groups)) { lsSet('groups', JSON.stringify(w.groups)); groupNames = loadGroups(); renderGroups(); }
  if (w.units) { setUnits(w.units); $('#units').value = units; }
  if (w.lang && I18N[w.lang]) { setLang(w.lang); $('#lang').value = currentLang; }
  try {
    cfg = normalizeCfg(await api('/api/config'));
    renderModes();
    fillStatic();
  } catch (err) {
    toast(t('loadFail'), true);
    return;
  }
  setDirty(true);
  toast(t('backupImported'));
}

$('#backupExport').addEventListener('click', exportBackup);
$('#backupImport').addEventListener('click', () => $('#backupFile').click());
$('#backupFile').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = ''; /* the same file can be chosen again */
  if (file) await importBackup(file);
});

/* ---------- Finger rules ----------
   A regular finger (slot 10 and up) starts one of the own profiles. The setting is one text like "12:0,13:2". */

const FMAP_MAX = 8;

/* "12:0,13:2" to [{ id, p }]. Returns null when the text is not valid. */
function fmapParse(text, slots = cfg ? cfg.custom.length : 6) {
  if (text === '') return [];
  if (!/^\d+:\d+(,\d+:\d+)*$/.test(text)) return null;
  const rules = text.split(',').map(s => { const [id, p] = s.split(':').map(Number); return { id, p }; });
  const ids = new Set();
  for (const r of rules) {
    if (r.id < 10 || r.id > 300 || r.p >= slots || ids.has(r.id)) return null;
    ids.add(r.id);
  }
  return rules.length <= FMAP_MAX ? rules : null;
}

function renderFmap() {
  const list = $('#fmapList');
  if (!list || !cfg) return;
  const rules = fmapParse(cfg.fmap) || [];
  const profiles = cfg.custom.map((p, n) => ({ p, n })).filter(x => x.p.en);
  list.innerHTML = rules.map((r, i) => `<li data-i="${i}">
      <label><span>${t('fpRulesSlot')}</span><input type="number" min="10" max="300" step="1" value="${r.id}" data-fm="id"></label>
      <select data-fm="p" aria-label="${t('comboTitle')}">${profiles.map(({ p, n }) =>
        `<option value="${n}"${n === r.p ? ' selected' : ''}>${esc(p.name || t('profileDefault', { n: n + 1 }))}</option>`).join('')}</select>
      <button type="button" class="step-btn" data-fm-del title="${t('fpRulesRemove')}" aria-label="${t('fpRulesRemove')}">${ICON_X}</button>
    </li>`).join('');
  const note = $('#fmapNote');
  note.textContent = !profiles.length ? t('fpRulesNoProfile') : !rules.length ? t('fpRulesNone') : '';
  note.hidden = !note.textContent;
  $('#fmapAdd').disabled = !profiles.length || rules.length >= FMAP_MAX;
}

async function commitFmap(rules) {
  const text = rules.map(r => `${r.id}:${r.p}`).join(',');
  if (fmapParse(text) === null) { toast(t('fpRulesInvalid'), true); renderFmap(); return; }
  try {
    await api('/api/config', { fmap: text });
    cfg.fmap = text;
    setDirty(true);
  } catch (err) {
    toast(t('applyFail'), true);
  }
  renderFmap();
}

const fmapFromDom = () => $$('#fmapList li').map(li => ({
  id: Math.round(Number($('[data-fm="id"]', li).value)),
  p: Number($('[data-fm="p"]', li).value),
}));

document.addEventListener('change', e => {
  if (e.target.closest('[data-fm]')) commitFmap(fmapFromDom());
});
document.addEventListener('click', e => {
  const del = e.target.closest('[data-fm-del]');
  if (!del) return;
  const rules = fmapFromDom();
  rules.splice(Number(del.closest('li').dataset.i), 1);
  commitFmap(rules);
});
$('#fmapAdd').addEventListener('click', () => {
  const first = cfg.custom.findIndex(p => p.en);
  if (first < 0) return;
  const rules = fmapFromDom();
  let id = 10;
  while (rules.some(r => r.id === id)) id++;
  commitFmap([...rules, { id, p: first }]);
});

/* ---------- Theft alarm ---------- */

$('#alarmTest').addEventListener('click', async () => {
  try {
    await api('/api/alarm/test', {});
    toast(t('alarmTestDone'));
  } catch (err) {
    toast(t('applyFail'), true);
  }
});

/* ---------- Diagnosis ---------- */

/* Fault codes of the VESC (mc_fault_code), by number */
const VESC_FAULTS = ['NONE', 'OVER_VOLTAGE', 'UNDER_VOLTAGE', 'DRV', 'ABS_OVER_CURRENT', 'OVER_TEMP_FET', 'OVER_TEMP_MOTOR',
  'GATE_DRIVER_OVER_VOLTAGE', 'GATE_DRIVER_UNDER_VOLTAGE', 'MCU_UNDER_VOLTAGE', 'BOOTING_FROM_WATCHDOG_RESET', 'ENCODER_SPI',
  'ENCODER_SINCOS_BELOW_MIN_AMPLITUDE', 'ENCODER_SINCOS_ABOVE_MAX_AMPLITUDE', 'FLASH_CORRUPTION', 'FLASH_CORRUPTION_APP_CFG',
  'FLASH_CORRUPTION_MC_CFG', 'ENCODER_NO_MAGNET', 'ENCODER_MAGNET_TOO_STRONG', 'PHASE_FILTER', 'ENCODER_FAULT', 'LV_OUTPUT_FAULT'];

const faultName = n => (n === 0 ? t('diagNoFault') : VESC_FAULTS[n] ? `${n} ${VESC_FAULTS[n]}` : String(n));

let diag = null;
let diagTimer = 0;
let diagStamp = '';

/* [label, state (ok, bad, na), text] for the health check */
function diagChecks(d) {
  const bad = ['crash', 'watchdog', 'brownout'].includes(d.reset);
  return [
    [t('diagVescLink'), d.vesc.ok ? 'ok' : 'bad', t(d.vesc.ok ? 'connected' : 'notConnected')],
    [t('diagFaults'), d.vesc.ok ? (d.vesc.fault ? 'bad' : 'ok') : 'na', d.vesc.ok ? faultName(d.vesc.fault) : '-'],
    [t('bms'), d.bms ? 'ok' : 'bad', t(d.bms ? 'connected' : 'notConnected')],
    [t('diagDisplayLink'), d.display ? 'ok' : 'bad', t(d.display ? 'connected' : 'noDisplayData')],
    [t('tabFingerprint'), d.fp ? 'ok' : 'na', t(d.fp ? 'connected' : 'diagNotFitted')],
    [t('diagMemory'), d.heapMin >= 30000 ? 'ok' : 'bad', t('diagMemoryValue', { a: Math.round(d.heapFree / 1024), b: Math.round(d.heapMin / 1024) })],
    [t('diagLastStart'), bad ? 'bad' : 'ok', t('diagReset_' + d.reset.replace(/ /g, '_'))],
  ];
}

function diagSystemRows(d) {
  const w = d.wifi;
  return [
    [t('uptime'), fmtDuration(d.up)],
    [t('diagLastStart'), t('diagReset_' + d.reset.replace(/ /g, '_'))],
    [t('fwVersion'), fwVersion || '-'],
    [t('diagChip'), `${d.model} rev ${d.rev}, ${d.cpu} MHz`],
    [t('diagFlash'), `${Math.round(d.flashKb / 1024)} MB`],
    [t('diagMemory'), t('diagMemoryValue', { a: Math.round(d.heapFree / 1024), b: Math.round(d.heapMin / 1024) })],
    [t('diagChipTemp'), fmt(d.chipTemp, 1) + ' °C'],
    [t('diagWifi'), t(w.mode === 'ap' ? 'diagWifiAp' : 'diagWifiSta')],
    [t('networkName'), w.ssid || '-'],
    [t('diagIp'), w.ip],
    [t(w.mode === 'ap' ? 'diagClients' : 'diagSignal'), w.mode === 'ap' ? String(w.clients) : w.rssi + ' dBm'],
  ];
}

function diagVescRows(d) {
  return [
    [t('diagVescFw'), d.vesc.ok ? `${d.vesc.fwMajor}.${d.vesc.fwMinor}` : '-'],
    [t('faultCode'), d.vesc.ok ? faultName(d.vesc.fault) : '-'],
    [t('diagWheel'), d.vesc.wheelMm ? `${d.vesc.wheelMm} mm` : '-'],
    [t('diagPoles'), d.vesc.poles ? String(d.vesc.poles) : '-'],
    [t('locked'), t(d.locked ? 'yes' : 'no')],
    [t('diagAlarms'), String(d.alarms)],
  ];
}

const diagKv = rows => rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');

function renderDiag(d) {
  diag = d;
  $('#diagChecks').innerHTML = diagChecks(d).map(([name, state, text]) =>
    `<li class="${state}"><span class="dot" aria-hidden="true"></span><span class="name">${esc(name)}</span><em>${esc(text)}</em></li>`).join('');
  $('#diagSystem').innerHTML = diagKv(diagSystemRows(d));
  $('#diagVesc').innerHTML = diagKv(diagVescRows(d));
  const log = [...d.log].reverse();
  $('#diagLog').innerHTML = log.length
    ? log.map(e => `<li><time>${fmtDuration(e.t)}</time><span>${esc(e.m)}</span></li>`).join('')
    : `<li class="empty">${t('diagLogEmpty')}</li>`;
}

/* Plain text of the whole diagnosis, to paste into a bug report. */
function diagReport() {
  if (!diag) return '';
  const lines = [`Hyper VCU Police Edition ${fwVersion} (${$('#fw-build').textContent})`, ''];
  for (const [name, state, text] of diagChecks(diag)) lines.push(`[${state.toUpperCase()}] ${name}: ${text}`);
  lines.push('');
  for (const [k, v] of [...diagSystemRows(diag), ...diagVescRows(diag)]) lines.push(`${k}: ${v}`);
  lines.push('', t('diagLog'));
  for (const e of diag.log) lines.push(`${fmtDuration(e.t)}  ${e.m}`);
  return lines.join('\n');
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
  } catch (err) { /* try the fallback */ }
  /* The VCU is served over plain http, where the clipboard API is not available */
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (err) { /* not allowed */ }
  area.remove();
  return ok;
}

$('#diagCopy').addEventListener('click', async () => {
  toast(t(await copyText(diagReport()) ? 'diagCopied' : 'diagCopyFail'), false);
});

let diagRun = 0; /* every start or stop gets a new number, so an answer that arrives late does not start a second loop */

async function diagPoll(run) {
  try {
    renderDiag(await api('/api/diag'));
    diagStamp = new Date().toLocaleTimeString();
    setText('diagState', t('diagUpdated', { n: diagStamp }));
  } catch (err) {
    setText('diagState', t('linkLost'));
  }
  if (run === diagRun) diagTimer = setTimeout(() => diagPoll(run), 2000);
}

function stopDiag() {
  diagRun++;
  clearTimeout(diagTimer);
}

function startDiag() {
  stopDiag();
  diagPoll(diagRun);
}

/* ---------- Update check ---------- */

let lastUpdate = null; /* { rel, newer } of the last answer */
const UPDATE_DAY_MS = 24 * 3600 * 1000;

function renderUpdate() {
  const chip = $('#updateChip');
  if (!lastUpdate) { chip.hidden = true; return; }
  const { rel, newer } = lastUpdate;
  setText('updResult', t(newer ? 'updAvailable' : 'updCurrent', { v: rel.tag, cur: fwVersion }));
  $('#updResult').classList.toggle('new', newer);
  const notes = $('#updNotes');
  notes.hidden = !newer || !rel.notes;
  notes.textContent = (rel.notes || '').slice(0, 1200);
  const dl = $('#updDownload'), page = $('#updPage');
  dl.hidden = !newer || !rel.asset;
  dl.href = rel.asset || '#';
  page.hidden = !newer || !rel.url;
  page.href = rel.url || '#';
  chip.hidden = !newer;
  chip.textContent = t('updChip', { v: rel.tag });
}

async function runUpdateCheck(manual) {
  const btn = $('#updCheck');
  if (manual) { btn.disabled = true; setText('updResult', t('updChecking')); $('#updResult').classList.remove('new'); }
  try {
    const rel = await fetchLatestRelease();
    lastUpdate = { rel, newer: isNewer(rel.tag, fwVersion) };
    lsSet('updateInfo', JSON.stringify({ rel: { ...rel, notes: (rel.notes || '').slice(0, 1200) }, at: Date.now() }));
    renderUpdate();
  } catch (err) {
    if (manual) setText('updResult', t('upd_' + (['nonet', 'notfound', 'failed'].includes(err.message) ? err.message : 'failed')));
  }
  lsSet('updateChecked', String(Date.now()));
  btn.disabled = false;
}

function initUpdate() {
  const auto = $('#updAuto');
  auto.checked = lsGet('updateAuto') !== '0';
  auto.addEventListener('change', () => lsSet('updateAuto', auto.checked ? '1' : '0'));
  $('#updCheck').addEventListener('click', () => runUpdateCheck(true));
  $('#updateChip').addEventListener('click', e => {
    e.preventDefault();
    showTab('system');
    $('#updateCard').scrollIntoView({ block: 'center' });
  });
  try { /* show the last answer right away, also when there is no internet now */
    const saved = JSON.parse(lsGet('updateInfo') || 'null');
    if (saved && saved.rel && saved.rel.tag) lastUpdate = { rel: saved.rel, newer: isNewer(saved.rel.tag, fwVersion) };
  } catch (err) { /* ignore */ }
  renderUpdate();
  if (auto.checked && Date.now() - Number(lsGet('updateChecked') || 0) > UPDATE_DAY_MS) runUpdateCheck(false);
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
  setText('s-tmot', fmt(s.tmot, 0) + ' °C');
  setText('s-tfet', fmt(s.tfet, 0) + ' °C');
  setText('s-fault', String(s.fault));

  setText('s-bms', t(s.bms ? 'connected' : 'notAvailable'));
  setText('s-soc', s.bms ? fmt(s.soc, 0) + ' %' : '-');
  setText('s-wh', s.bms ? fmt(s.remWh, 0) + ' Wh' : '-');
  setText('s-whkm', fmt(toCons(s.whkm), 1) + ' ' + consUnit());
  setText('s-range', s.bms ? fmt(toDist(s.range), 1) + ' ' + distUnit() : '-');
  setText('s-bvolt', s.bms ? fmt(s.bvolt, 2) + ' V' : '-');
  setText('s-bamp', s.bms ? fmt(s.bamp, 2) + ' A' : '-');
  setText('s-btemp', s.bms ? fmt(s.bmsTemp, 1) + ' °C' : '-');
  const cells = s.bms ? s.cells || [] : [];
  $('#cells').innerHTML = cellBarsHtml(cells);
  if (cells.length > 1) {
    const lo = Math.min(...cells), hi = Math.max(...cells);
    const avg = cells.reduce((a, b) => a + b, 0) / cells.length;
    setText('cellSum', t('cellsSummary', { d: fmt((hi - lo) * 1000, 0), a: lo.toFixed(3), b: hi.toFixed(3), c: avg.toFixed(3) }));
  } else {
    setText('cellSum', t('dNoBattery'));
  }

  const trip = tripInfo(s);
  setText('s-trdist', fmt(trip.dist, 2) + ' ' + distUnit());
  setText('s-trtime', trip.time);
  setText('s-travg', fmt(trip.avg, 1) + ' ' + speedUnit());
  setText('s-trmax', fmt(trip.max, 1) + ' ' + speedUnit());
  setText('s-trwh', fmt(trip.wh, 0) + ' Wh');
  setText('s-trcons', trip.cons === null ? '-' : fmt(trip.cons, 1) + ' ' + consUnit());
  setText('s-odo', fmt(trip.odo, 1) + ' ' + distUnit());
  renderOdoConfirm(s);
  if (document.activeElement !== $('#odoInput') && !$('#odoSave').classList.contains('primary')) {
    odoShown = trip.odo.toFixed(1);
    $('#odoInput').value = odoShown; /* a number that was typed but not applied yet stays */
  }

  const active = evalWarnings(s, warn);
  $('#statusWarnList').replaceChildren(...(active.length ? active : [{ level: 'ok', text: t('warnNone') }]).map(w => {
    const li = document.createElement('li');
    li.className = w.level;
    li.textContent = w.text;
    return li;
  }));

  setText('s-conn', t(s.conn ? 'connected' : 'noDisplayData'));
  setText('s-mode', s.mode ? String(s.mode) : t('off'));
  setText('s-master', yesNo(s.master));
  setText('s-zero', yesNo(s.zero));
  setText('s-locked', yesNo(s.locked));
  setText('s-valet', yesNo(s.valet));
  setText('s-disp', t(s.dispOff ? 'off' : 'dispStateOn'));
  $('#dispToggle').textContent = t(s.dispOff ? 'dispTurnOn' : 'dispTurnOff');
  dispIsOff = !!s.dispOff;
  $('#fwNote').hidden = !!s.fwOk || !s.vesc; /* the switch of a gear only works with FOC and field weakening in the VESC */
  setText('s-cruise', s.cruise ? t('cruiseChip', { n: fmt(toSpeed(s.cruise), 0), u: speedUnit() }) : t('off'));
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
  renderWarnRules();
  if (cfg) fillStatic();
  if (lastState) renderState(lastState);
});

document.addEventListener('langchange', () => {
  renderModes();
  setDirty(dirty);
  renderLink();
  resetClearButton();
  resetTripButton();
  renderPresets();
  renderColors();
  buildColsSelect();
  renderCardList();
  renderWarnRules();
  renderUpdate();
  if (diag) renderDiag(diag);
  if (lastState) renderState(lastState);
});

/* ---------- Start ---------- */

(async function init() {
  if (DEMO) $('#linkState').title = 'Simulated data';
  initLanguage();
  initUnits();
  initDash();
  initWarnings();
  renderPresets();
  renderColors();
  loadInfo().then(initUpdate);
  try {
    cfg = normalizeCfg(await api('/api/config'));
    renderModes();
    fillStatic();
  } catch (err) {
    toast(t('loadFail'), true);
  }
  showTab(lsGet('tab') || 'status');
  poll();
})();
