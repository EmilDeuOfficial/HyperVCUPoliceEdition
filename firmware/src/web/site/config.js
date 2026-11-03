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

/* The input rows of one profile. prefix is the start of the setting keys, for example m0_1_ or c2_. */
function profileFields(prefix, m) {
  let html = '';
  for (const f of MODE_FIELDS) {
    const key = prefix + f.key;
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
  return html;
}

function nameField(prefix, name, placeholder) {
  return `<label class="text-field"><span>${t('profileName')}</span>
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
  return parseCombo(id === 'master' ? cfg.masterCombo : cfg.custom[id].combo);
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
    await api('/api/config', { [id === 'master' ? 'master_combo' : `c${id}_combo`]: text });
    if (id === 'master') cfg.masterCombo = text; else cfg.custom[id].combo = text;
    setDirty(true);
  } catch (err) {
    toast(t(err.status === 409 ? 'comboUsed' : 'applyFail'), true);
  }
  delete comboDraft[id];
  renderModes();
}

function stepsFromDom(editor) {
  return $$('li', editor).map(li => ({
    type: Number($('[data-step="type"]', li).value),
    count: Math.max(1, Math.min(9, Math.round(Number($('[data-step="count"]', li).value) || 1))),
  }));
}

document.addEventListener('change', e => {
  const editor = e.target.closest('[data-combo-id]');
  if (!editor || !e.target.closest('[data-step]')) return;
  commitCombo(editor.dataset.comboId === 'master' ? 'master' : Number(editor.dataset.comboId), stepsFromDom(editor));
});

document.addEventListener('click', e => {
  const editor = e.target.closest('[data-combo-id]');
  if (!editor) return;
  const id = editor.dataset.comboId === 'master' ? 'master' : Number(editor.dataset.comboId);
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

function customCard(n, p) {
  const card = document.createElement('div');
  card.className = 'card mode-card custom';
  const fallback = t('profileDefault', { n: n + 1 });
  card.innerHTML = `<div class="card-head"><h3>${esc(p.name || fallback)}</h3>
    <button type="button" class="btn small danger" data-del="${n}">${t('deleteProfile')}</button></div>`
    + nameField(`c${n}_`, p.name, fallback) + profileFields(`c${n}_`, p)
    + `<div class="combo-title">${t('comboTitle')}</div>` + comboEditor(n);
  return card;
}

function renderModes() {
  if (!cfg) return;
  const custom = activeSet === 2;
  const host = $('#modeCards');
  if (custom) host.replaceChildren(...cfg.custom.map((p, n) => (p.en ? customCard(n, p) : null)).filter(Boolean));
  else host.replaceChildren(...cfg.modes[activeSet].map((m, i) => modeCard(activeSet, i, m)));
  if (activeSet === 1) {
    const card = document.createElement('div');
    card.className = 'card mode-card master';
    card.innerHTML = `<h3>${t('masterComboTitle')}</h3><p>${t('masterComboHint')}</p>` + comboEditor('master');
    host.appendChild(card);
  }
  $('#comboGapCard').hidden = activeSet === 0;
  $('#customHint').hidden = activeSet === 0;
  $('#comboGap').value = (cfg.comboGap / 1000).toFixed(1);
  const used = cfg.custom.filter(p => p.en).length;
  $('#customBar').hidden = !custom;
  $('#noProfiles').hidden = !(custom && used === 0);
  $('#addProfile').disabled = used >= cfg.custom.length;
  $('#set-normal').setAttribute('aria-pressed', String(activeSet === 0));
  $('#set-master').setAttribute('aria-pressed', String(activeSet === 1));
  $('#set-custom').setAttribute('aria-pressed', String(activeSet === 2));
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
  let m = /^m(\d)_(\d)_(cur|spd|cm|zs|name)$/.exec(key);
  if (m) { cfg.modes[+m[1]][+m[2]][m[3]] = m[3] === 'name' ? String(value) : Number(value); return; }
  m = /^c(\d)_(cur|spd|cm|zs|name)$/.exec(key);
  if (m) cfg.custom[+m[1]][m[2]] = m[2] === 'name' ? String(value) : Number(value);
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
  const data = { [`c${n}_en`]: 1, [`c${n}_cur`]: 20, [`c${n}_spd`]: 15, [`c${n}_cm`]: 0, [`c${n}_zs`]: 0 };
  try {
    await api('/api/config', data);
    Object.assign(cfg.custom[n], { en: 1, cur: 20, spd: 15, cm: 0, zs: 0, name: '', combo: '' });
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
    Object.assign(cfg.custom[n], { en: 0, name: '', combo: '' });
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

function renderDash() {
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
    cfg.custom = cfg.custom || [];
    cfg.masterCombo = cfg.masterCombo || '';
    cfg.comboGap = cfg.comboGap || 1500;
    cfg.comboMinInputs = cfg.comboMinInputs || 3;
    cfg.comboMaxInputs = cfg.comboMaxInputs || 12;
    cfg.maxSteps = cfg.maxSteps || 6;
    renderModes();
    fillStatic();
  } catch (err) {
    toast(t('loadFail'), true);
  }
  showTab(lsGet('tab') || 'status');
  poll();
})();
