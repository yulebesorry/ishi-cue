/**
 * ISHI Q — profile sync from the web app.
 *
 * Runs only on the ISHI Q web app. Reads the vision profile the app saved
 * after Calibrate (localStorage key 'ishi-cue.visionProfile') and keeps a
 * copy in the extension's local storage, so the popup can offer to use it.
 * It never changes your extension settings by itself: you choose in the popup.
 * Nothing leaves the browser.
 */
(() => {
'use strict';
if (globalThis.__icueAppSyncLoaded) return;
globalThis.__icueAppSyncLoaded = true;

const KEY = 'ishi-cue.visionProfile';
const TYPES = ['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia', 'none'];

function read() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!p || !TYPES.includes(p.type) || typeof p.severity !== 'number') return null;
    return {
      type: p.type,
      severity: Math.max(0.05, Math.min(1, p.severity)),
      confidence: ['low', 'medium', 'high'].includes(p.confidence) ? p.confidence : 'low',
      calibratedAt: typeof p.calibratedAt === 'string' ? p.calibratedAt : null,
    };
  } catch {
    return null;
  }
}

function sync() {
  const profile = read();
  if (profile) chrome.storage.local.set({ appProfile: profile });
  else chrome.storage.local.remove('appProfile');
}

sync();
window.addEventListener('ishiq:profile', sync);            // same tab, from the app
window.addEventListener('storage', (e) => { if (e.key === KEY) sync(); }); // other tabs
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
})();
