/**
 * ISHI Q — Name a color.
 *
 * Started from the popup button or the keyboard shortcut. The page gets a
 * crosshair; click any color and a card says what it's called. Each click
 * takes a screenshot of the visible tab with the correction filter briefly
 * removed, so the name always describes the page's true color, not the
 * recolored one. Nothing is stored or sent anywhere: the screenshot is read
 * for one pixel patch and dropped.
 *
 * Depends on colornames.js (loaded first in the same content-script world).
 */
(() => {
'use strict';
if (globalThis.__icuePickerLoaded) return;
globalThis.__icuePickerLoaded = true;
if (window.top !== window) return; // only the top frame runs the picker

const HOST_ID = 'icue-picker-host';
const MAX_PICKS = 6;
let host = null, root = null, picks = [];

const CSS = `
  :host { all: initial; }
  .layer { position: fixed; inset: 0; z-index: 2147483646; cursor: crosshair; }
  .bar, .panel, .mark { font: 600 13px/1.35 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; color: #121939; }
  .bar {
    position: fixed; top: 12px; left: 50%; transform: translateX(-50%); z-index: 2147483647;
    display: flex; align-items: center; gap: 12px; padding: 8px 8px 8px 14px;
    background: #fff; border: 2px solid #121939; box-shadow: 4px 4px 0 #121939; cursor: default;
  }
  .bar b { font-weight: 800; }
  button {
    font: 800 12px/1 ui-sans-serif, system-ui, sans-serif; letter-spacing: .04em;
    padding: 8px 10px; background: #121939; color: #fff; border: 0; cursor: pointer;
  }
  button:focus-visible { outline: 3px solid #2855A8; outline-offset: 2px; }
  .panel {
    position: fixed; right: 12px; bottom: 12px; z-index: 2147483647; width: 280px; max-width: calc(100vw - 24px);
    background: #fff; border: 2px solid #121939; box-shadow: 4px 4px 0 #121939; cursor: default;
  }
  .panel h2 { margin: 0; padding: 8px 12px; font: 800 11px/1 ui-monospace, Menlo, monospace; letter-spacing: .12em; text-transform: uppercase; border-bottom: 2px solid #121939; }
  .panel ol { list-style: none; margin: 0; padding: 4px 0; }
  .panel li { display: grid; grid-template-columns: 18px 36px 1fr; gap: 10px; align-items: center; padding: 6px 12px; }
  .num { font: 800 12px ui-monospace, Menlo, monospace; }
  .sw { width: 36px; height: 36px; border: 2px solid #121939; }
  .name { display: block; font-size: 16px; font-weight: 800; }
  .fam { display: block; font-size: 12px; color: #3A3D52; }
  .hex { font-family: ui-monospace, Menlo, monospace; }
  .empty, .err { padding: 10px 12px; margin: 0; font-size: 12px; }
  .err { color: #8a1c1c; }
  .mark {
    position: fixed; z-index: 2147483647; width: 22px; height: 22px; margin: -11px 0 0 -11px;
    display: flex; align-items: center; justify-content: center; pointer-events: none;
    font: 800 11px ui-monospace, Menlo, monospace; background: #fff; border: 2px solid #121939;
  }
`;

function el(tag, attrs = {}, text) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}

function start() {
  if (host) return;
  host = el('div', { id: HOST_ID });
  root = host.attachShadow({ mode: 'open' });
  root.appendChild(el('style', {}, CSS));

  const layer = el('div', { class: 'layer' });
  layer.addEventListener('pointerdown', onPick);
  root.appendChild(layer);

  const bar = el('div', { class: 'bar', role: 'status' });
  bar.append(el('span', {}, 'Click any color to name it. '), el('b', {}, 'Esc'), el('span', {}, ' to stop.'));
  const done = el('button', { type: 'button' }, 'Done');
  done.addEventListener('click', stop);
  bar.appendChild(done);
  root.appendChild(bar);

  const panel = el('section', { class: 'panel', 'aria-live': 'polite' });
  panel.append(el('h2', {}, 'ISHI Q · Named colors'), el('p', { class: 'empty' }, 'Nothing yet. Click the page.'));
  root.appendChild(panel);

  document.documentElement.appendChild(host);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('scroll', clearMarks, { passive: true });
  done.focus();
}

function stop() {
  if (!host) return;
  host.remove();
  host = root = null;
  picks = [];
  window.removeEventListener('keydown', onKey, true);
  window.removeEventListener('scroll', clearMarks);
}

function onKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); stop(); }
}

function clearMarks() {
  if (root) root.querySelectorAll('.mark').forEach(m => m.remove());
}

// Hide our UI and the correction filter, screenshot, then put both back.
async function captureTrueColors() {
  const html = document.documentElement;
  const savedFilter = html.style.getPropertyValue('filter');
  const savedPriority = html.style.getPropertyPriority('filter');
  host.style.setProperty('display', 'none', 'important');
  html.style.removeProperty('filter');
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  try {
    const res = await chrome.runtime.sendMessage({ type: 'icue-capture' });
    if (!res || !res.dataUrl) throw new Error(res && res.error || 'capture failed');
    return res.dataUrl;
  } finally {
    if (savedFilter) html.style.setProperty('filter', savedFilter, savedPriority);
    if (host) host.style.removeProperty('display');
  }
}

async function sample(dataUrl, x, y) {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const scale = img.naturalWidth / window.innerWidth;
  const cx = Math.round(x * scale), cy = Math.round(y * scale);
  const c = document.createElement('canvas');
  c.width = 3; c.height = 3;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, cx - 1, cy - 1, 3, 3, 0, 0, 3, 3);
  const d = ctx.getImageData(0, 0, 3, 3).data;
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  return globalThis.IshiQColorNames.describe(r / 9, g / 9, b / 9);
}

// Chrome allows about two tab screenshots a second, so clicks queue up and
// run in order instead of being dropped.
const MIN_GAP_MS = 550;
let queue = Promise.resolve();
let lastCapture = 0;

function onPick(e) {
  e.preventDefault();
  e.stopPropagation();
  const { clientX: x, clientY: y } = e;
  queue = queue.then(() => pickAt(x, y));
}

async function pickAt(x, y) {
  if (!root) return;
  const wait = lastCapture + MIN_GAP_MS - Date.now();
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  if (!root) return;
  try {
    const dataUrl = await captureTrueColors();
    lastCapture = Date.now();
    const info = await sample(dataUrl, x, y);
    if (!info || !root) return;
    picks.push({ x, y, info });
    if (picks.length > MAX_PICKS) picks.shift();
    render();
  } catch (err) {
    lastCapture = Date.now();
    showError('Couldn’t read this page’s colors. Try again in a moment.');
  }
}

function showError(msg) {
  if (!root) return;
  const panel = root.querySelector('.panel');
  panel.querySelector('.err')?.remove();
  panel.appendChild(el('p', { class: 'err' }, msg));
}

function render() {
  const panel = root.querySelector('.panel');
  panel.querySelectorAll('ol, .empty, .err').forEach(n => n.remove());
  clearMarks();
  const ol = el('ol');
  picks.forEach((p, i) => {
    const li = el('li');
    const sw = el('span', { class: 'sw' });
    sw.style.background = p.info.hex;
    const text = el('span');
    const fam = el('span', { class: 'fam' }, p.info.family + ' · ');
    fam.appendChild(el('span', { class: 'hex' }, p.info.hex));
    text.append(el('span', { class: 'name' }, p.info.name), fam);
    li.append(el('span', { class: 'num' }, String(i + 1)), sw, text);
    ol.appendChild(li);

    const m = el('span', { class: 'mark' }, String(i + 1));
    m.style.left = p.x + 'px';
    m.style.top = p.y + 'px';
    root.appendChild(m);
  });
  panel.appendChild(ol);
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'icue-pick') start();
});
})();
