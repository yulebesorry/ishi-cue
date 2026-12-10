'use strict';

const DEFAULTS = {
  enabled: true,
  type: 'deuteranopia',
  severity: 1.0,
  strength: 0.8,
  disabledHosts: [],
};

const $ = (id) => document.getElementById(id);
let settings = { ...DEFAULTS };
let currentHost = null;

function save() {
  chrome.storage.sync.set(settings);
}

const TYPE_NAMES = {
  protanopia: 'Protanopia', deuteranopia: 'Deuteranopia',
  tritanopia: 'Tritanopia', achromatopsia: 'Achromatopsia',
};
let appProfile = null;

// Show the profile saved by Calibrate in the ISHI Q web app, and offer it
// when it differs from the extension's settings. Never applied silently.
function renderAppProfile() {
  const box = $('from-app');
  if (!appProfile) { box.hidden = true; return; }
  box.hidden = false;
  const text = $('from-app-text');
  const use = $('use-profile');
  const when = appProfile.calibratedAt
    ? new Date(appProfile.calibratedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    : null;
  text.textContent = '';
  if (appProfile.type === 'none') {
    text.append('Your screening found no color vision difference.');
    use.hidden = true;
  } else {
    const pct = Math.round(appProfile.severity * 100);
    const matches = settings.type === appProfile.type && Math.abs(settings.severity - appProfile.severity) < 0.01;
    text.append(`${TYPE_NAMES[appProfile.type]} · ${pct}% severity`);
    const small = document.createElement('small');
    small.textContent = matches ? '✓ The extension is using this profile.' : 'The extension is set differently.';
    text.append(small);
    use.hidden = matches;
  }
  if (when) {
    const s = document.createElement('small');
    s.textContent = 'Saved ' + when + (appProfile.confidence === 'low' ? ' · picked by hand or a quick screening' : '');
    text.append(s);
  }
}

$('use-profile').addEventListener('click', () => {
  if (!appProfile || appProfile.type === 'none') return;
  settings.type = appProfile.type;
  settings.severity = appProfile.severity;
  settings.enabled = true;
  save();
  render();
});

chrome.storage.local.get('appProfile', (r) => { appProfile = r.appProfile || null; render(); });
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.appProfile) { appProfile = changes.appProfile.newValue || null; render(); }
});

function render() {
  renderAppProfile();
  $('enabled').checked = settings.enabled;
  $('switch-state').textContent = settings.enabled ? 'On' : 'Off';
  document.querySelectorAll('#types button').forEach((b) => {
    b.classList.toggle('active', b.dataset.type === settings.type);
  });
  $('severity').value = settings.severity;
  $('severity-value').textContent = Math.round(settings.severity * 100) + '%';
  $('strength').value = settings.strength;
  $('strength-value').textContent = Math.round(settings.strength * 100) + '%';
  if (currentHost) {
    $('host-label').textContent = 'Disable on ' + currentHost;
    $('host-disabled').checked = (settings.disabledHosts || []).includes(currentHost);
  }
}

$('enabled').addEventListener('change', (e) => {
  settings.enabled = e.target.checked;
  save();
  render();
});

document.querySelectorAll('#types button').forEach((b) => {
  b.addEventListener('click', () => {
    settings.type = b.dataset.type;
    save();
    render();
  });
});

$('severity').addEventListener('input', (e) => {
  settings.severity = parseFloat(e.target.value);
  save();
  render();
});

$('strength').addEventListener('input', (e) => {
  settings.strength = parseFloat(e.target.value);
  save();
  render();
});

$('host-disabled').addEventListener('change', (e) => {
  if (!currentHost) return;
  const set = new Set(settings.disabledHosts || []);
  if (e.target.checked) set.add(currentHost);
  else set.delete(currentHost);
  settings.disabledHosts = [...set];
  save();
});

chrome.storage.sync.get(DEFAULTS, (loaded) => {
  settings = { ...DEFAULTS, ...loaded };
  render();
});

chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  try {
    const url = new URL(tabs[0].url);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      currentHost = url.hostname;
    }
  } catch { /* chrome:// pages etc. */ }
  render();
});

// Name a color: hand off to the background worker (which can inject the
// picker if this tab predates the install), then close so the page is clickable.
$('name-color').addEventListener('click', () => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    if (!tab || !/^https?:/.test(tab.url || '')) {
      $('name-hint').textContent = 'Chrome doesn’t let extensions read colors on this page. Try a regular website.';
      $('name-hint').classList.add('err');
      return;
    }
    chrome.runtime.sendMessage({ type: 'icue-start-picker', tabId: tab.id }, (res) => {
      if (res && res.ok) window.close();
      else {
        $('name-hint').textContent = 'Couldn’t start on this page. Reload it and try again.';
        $('name-hint').classList.add('err');
      }
    });
  });
});
