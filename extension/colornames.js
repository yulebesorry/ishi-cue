/**
 * ISHI Q color naming — shared by the Chrome extension and the web app.
 *
 * Answers "what color is this?" in plain words, two ways:
 *   name   — the closest common color name ("Pine green", "Turquoise")
 *   family — a plain description built from hue and lightness
 *            ("dark blue-green"), so the answer still makes sense when the
 *            specific name is one the reader doesn't know.
 *
 * Everything is fixed math: the color is converted to OKLab and matched to
 * the nearest entry in a short list of common names. No network, no AI, and
 * the same color always gets the same answer.
 *
 * Names and reference values come from the xkcd color survey (Randall
 * Munroe, 2010; released CC0), which asked people what they call colors.
 *
 * Classic script, no modules: loads in a content script as-is and sets
 * globalThis.IshiQColorNames. The web app imports it for the same side effect.
 */
(() => {
'use strict';
if (globalThis.IshiQColorNames) return;

const NAMES = [
  // reds
  ['Red', '#e50000'], ['Red', '#ff0000'], ['Dark red', '#840000'], ['Maroon', '#650021'], ['Crimson', '#8c000f'],
  ['Scarlet', '#be0119'], ['Brick red', '#8f1402'], ['Rust', '#a83c09'], ['Burgundy', '#610023'],
  ['Wine', '#80013f'], ['Cherry', '#cf0234'], ['Tomato', '#ef4026'], ['Coral', '#fc5a50'],
  ['Salmon', '#ff796c'],
  // pinks and magentas
  ['Pink', '#ff81c0'], ['Hot pink', '#ff028d'], ['Light pink', '#ffd1df'], ['Rose', '#cf6275'],
  ['Dusty pink', '#d58a94'], ['Magenta', '#c20078'], ['Fuchsia', '#ed0dd9'], ['Raspberry', '#b00149'],
  // oranges and browns
  ['Orange', '#f97306'], ['Orange', '#ffa500'], ['Burnt orange', '#c04e01'], ['Peach', '#ffb07c'], ['Apricot', '#ffb16d'],
  ['Tangerine', '#ff9408'], ['Amber', '#feb308'], ['Brown', '#653700'], ['Light brown', '#ad8150'],
  ['Dark brown', '#341c02'], ['Chocolate', '#3d1c02'], ['Caramel', '#af6f09'], ['Tan', '#d1b26f'],
  ['Beige', '#e6daa6'], ['Sand', '#e2ca76'], ['Khaki', '#aaa662'],
  // yellows
  ['Yellow', '#ffff14'], ['Lemon', '#fdff52'], ['Gold', '#dbb40c'], ['Mustard', '#ceb301'],
  ['Pale yellow', '#ffff84'], ['Cream', '#ffffc2'],
  // yellow-greens and greens
  ['Olive', '#6e750e'], ['Olive green', '#677a04'], ['Lime', '#aaff32'], ['Chartreuse', '#c1f80a'],
  ['Yellow green', '#c0fb2d'], ['Yellow green', '#9acd32'], ['Pea green', '#8eab12'], ['Apple green', '#76cd26'], ['Green', '#15b01a'], ['Bright green', '#01ff07'], ['Grass green', '#3f9b0b'],
  ['Forest green', '#06470c'], ['Dark green', '#033500'], ['Pine green', '#0a481e'], ['Kelly green', '#02ab2e'],
  ['Emerald', '#01a049'], ['Jade', '#1fa774'], ['Mint', '#9ffeb0'], ['Sage', '#87ae73'],
  ['Seafoam', '#80f9ad'], ['Light green', '#96f97b'], ['Moss green', '#658b38'], ['Army green', '#4b5d16'],
  // blue-greens
  ['Teal', '#029386'], ['Dark teal', '#014d4e'], ['Turquoise', '#06c2ac'], ['Aqua', '#13eac9'],
  ['Cyan', '#00ffff'], ['Blue green', '#137e6d'], ['Dark cyan', '#0a888a'], ['Pale teal', '#82cbb2'],
  // blues
  ['Sky blue', '#75bbfd'], ['Light blue', '#95d0fc'], ['Baby blue', '#a2cffe'], ['Blue', '#0343df'],
  ['Royal blue', '#0504aa'], ['Cobalt', '#1e488f'], ['Navy', '#01153e'], ['Dark blue', '#00035b'],
  ['Denim', '#3b638c'], ['Steel blue', '#5a7d9a'], ['Slate blue', '#5b7c99'], ['Cornflower', '#6a79f7'],
  ['Azure', '#069af3'], ['Medium blue', '#2c6fbb'], ['Bright blue', '#0165fc'], ['Periwinkle', '#8e82fe'],
  // purples
  ['Indigo', '#380282'], ['Violet', '#9a0eea'], ['Purple', '#7e1e9c'], ['Dark purple', '#35063e'],
  ['Lavender', '#c79fef'], ['Lilac', '#cea2fd'], ['Plum', '#580f41'], ['Mauve', '#ae7181'],
  ['Eggplant', '#380835'], ['Grape', '#6c3461'],
  // neutrals
  ['White', '#ffffff'], ['Off-white', '#ffffe4'], ['Ivory', '#ffffcb'], ['Light gray', '#d8dcd6'],
  ['Silver', '#c5c9c7'], ['Gray', '#929591'], ['Gray', '#808080'], ['Medium gray', '#7d7f7c'], ['Slate', '#516572'], ['Charcoal', '#343837'],
  ['Dark gray', '#363737'], ['Black', '#000000'],
];

// ── color math (sRGB → linear → OKLab, Björn Ottosson 2020) ────────────────

function hexToRgb(hex) {
  const h = String(hex).replace('#', '').trim();
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  const n = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(n)) return null;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
}

const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };

function rgbToOklab(r, g, b) {
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}

const REF = NAMES.map(([name, hex]) => {
  const [r, g, b] = hexToRgb(hex);
  const lab = rgbToOklab(r, g, b);
  return { name, hex: hex.toUpperCase(), lab, neutral: Math.hypot(lab[1], lab[2]) < 0.03 };
});

// ── plain-word family from lightness, chroma, and hue ──────────────────────

function family(L, C, hue) {
  if (C < 0.03) {
    if (L > 0.95) return 'white';
    if (L > 0.78) return 'light gray';
    if (L > 0.5) return 'gray';
    if (L > 0.28) return 'dark gray';
    return 'black';
  }
  let base;
  if (hue < 12 || hue >= 345) base = 'pink-red';
  else if (hue < 42) base = 'red';
  else if (hue < 75) base = 'orange';
  else if (hue < 112) base = 'yellow';
  else if (hue < 132) base = 'yellow-green';
  else if (hue < 165) base = 'green';
  else if (hue < 222) base = 'blue-green';
  else if (hue < 280) base = 'blue';
  else if (hue < 345) base = L > 0.62 && C > 0.2 ? 'magenta' : 'purple';

  // Dark oranges and yellows read as brown and olive, not "dark orange".
  if ((base === 'orange' || base === 'red') && L < 0.55 && hue >= 30) base = 'brown';
  else if (base === 'yellow' && L < 0.62) base = 'olive';
  // Light reds and magentas read as pink.
  if ((base === 'red' || base === 'pink-red' || base === 'magenta') && L > 0.72) base = 'pink';
  if (base === 'pink-red') base = L > 0.6 ? 'pink' : 'red';

  const words = [];
  const bright = C > 0.2;
  if (L > 0.82 && base !== 'pink' && !bright) words.push('light');
  else if (L < 0.42 && base !== 'brown' && base !== 'olive') words.push('dark');
  if (C < 0.07) words.push('grayish');
  else if (bright) words.push('bright');
  words.push(base);
  return words.join(' ');
}

/**
 * describe('#0a481e') or describe(10, 72, 30)
 * → { hex, name, family, nameHex, distance }
 */
function describe(a, b, c) {
  let rgb;
  if (typeof a === 'string') rgb = hexToRgb(a);
  else rgb = [a, b, c];
  if (!rgb) return null;
  const [r, g, bl] = rgb.map(v => Math.max(0, Math.min(255, Math.round(v))));
  const [L, A, B] = rgbToOklab(r, g, bl);
  const C = Math.hypot(A, B);
  const hue = ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;

  // Grays only match gray names and colors only match color names, and hue
  // differences count double: people name by hue first, lightness second.
  const neutral = C < 0.03;
  let best = REF[0], bestD = Infinity;
  for (const ref of REF) {
    if (ref.neutral !== neutral) continue;
    const d = Math.hypot(L - ref.lab[0], 2 * (A - ref.lab[1]), 2 * (B - ref.lab[2]));
    if (d < bestD) { bestD = d; best = ref; }
  }
  return {
    hex: rgbToHex(r, g, bl),
    name: best.name,
    nameHex: best.hex,
    family: family(L, C, hue),
    distance: bestD,
  };
}

globalThis.IshiQColorNames = { describe, NAMES };
})();
