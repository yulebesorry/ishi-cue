import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Upload,
  Download,
  Glasses,
  Eye,
  Sliders,
  X,
  Clipboard,
  Wand2,
  Info,
  Pipette,
  Camera,
} from 'lucide-react';
import { CVDType, daltonizeImageData, simulateImageData } from '../cvd';
import { CB_LABELS, CB_DESCRIPTIONS } from '../colorUtils';
import { useActiveCVDProfile } from '../profile';
import { describeColor, ColorDescription } from '../colorNaming';
import { CameraLens } from './CameraLens';

interface NamedPick { id: number; u: number; v: number; info: ColorDescription }

const MAX_PICKS = 6;
const LOUPE_PX = 11;   // source pixels across the loupe
const LOUPE_SIZE = 132; // loupe size on screen

interface VisionLensViewProps {
  isDarkMode: boolean;
}

const CVD_TYPES: CVDType[] = ['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'];

const SEVERITY_PRESETS = [
  { label: 'Mild', value: 0.3 },
  { label: 'Moderate', value: 0.6 },
  { label: 'Severe', value: 0.85 },
  { label: 'Full', value: 1.0 },
];

// Cap processing size — keeps per-pixel work under ~2MP so slider changes feel live.
const MAX_DIMENSION = 1400;

// Procedural test chart: hue×lightness grid plus classic confusion pairs,
// so the lens is demonstrable before the user uploads anything.
function drawSampleChart(): HTMLCanvasElement {
  const w = 960, h = 640;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  // Hue × lightness grid (top two thirds)
  const cols = 18, rows = 6;
  const cw = w / cols, ch = (h * 0.62) / rows;
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      const hue = (x / cols) * 360;
      const light = 30 + (y / (rows - 1)) * 45;
      ctx.fillStyle = `hsl(${hue}, 85%, ${light}%)`;
      ctx.fillRect(x * cw, y * ch, Math.ceil(cw), Math.ceil(ch));
    }
  }

  // Confusable pairs (bottom third): red/green, orange/yellow-green, blue/purple
  const pairs = [
    ['#c0392b', '#27ae60'],
    ['#e67e22', '#9acd32'],
    ['#2e6fdb', '#7d3fbf'],
    ['#8b4513', '#556b2f'],
  ];
  const py = h * 0.66, ph = h * 0.30;
  const pw = w / pairs.length;
  pairs.forEach(([a, b], i) => {
    ctx.fillStyle = a;
    ctx.fillRect(i * pw + 12, py, pw - 24, ph / 2 - 6);
    ctx.fillStyle = b;
    ctx.fillRect(i * pw + 12, py + ph / 2 + 6, pw - 24, ph / 2 - 6);
  });
  return c;
}

export const VisionLensView: React.FC<VisionLensViewProps> = ({ isDarkMode }) => {
  const activeProfile = useActiveCVDProfile();
  const [source, setSource] = useState<HTMLImageElement | HTMLCanvasElement | null>(null);
  const [sourceName, setSourceName] = useState<string>('image');
  const [cvdType, setCvdType] = useState<CVDType>(activeProfile?.type ?? 'deuteranopia');
  const [severity, setSeverity] = useState(activeProfile?.severity ?? 1.0);

  // Adopt the profile live when it changes (e.g. header vision-mode picker)
  useEffect(() => {
    if (activeProfile) {
      setCvdType(activeProfile.type);
      setSeverity(activeProfile.severity);
    }
  }, [activeProfile?.type, activeProfile?.severity]);
  const [strength, setStrength] = useState(0.8);
  const [simulateView, setSimulateView] = useState(false);
  const [divider, setDivider] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Name a color: click the image to hear what a color is called. Always
  // reads the original pixels, never the corrected ones.
  const [nameMode, setNameMode] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [picks, setPicks] = useState<NamedPick[]>([]);
  const [hover, setHover] = useState<{ x: number; y: number; u: number; v: number } | null>(null);
  const [box, setBox] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const loupeRef = useRef<HTMLCanvasElement>(null);
  const pickId = useRef(0);

  const beforeCanvasRef = useRef<HTMLCanvasElement>(null);
  const afterCanvasRef = useRef<HTMLCanvasElement>(null);
  const compareRef = useRef<HTMLDivElement>(null);
  const sourceDataRef = useRef<ImageData | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const panel = isDarkMode ? 'bg-[#221E18]' : 'bg-[#FFFCF0]';
  const inner = isDarkMode ? 'bg-[#1E1A15]' : 'bg-stone-100';
  const muted = isDarkMode ? 'text-stone-300' : 'text-[#2C2418]';
  const strong = isDarkMode ? 'text-[#FFFCF0]' : 'text-[#1A1A1A]';

  const loadFile = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Please provide an image file.');
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setSource(img);
      setSourceName(file.name.replace(/\.[^.]+$/, '') || 'image');
      setError(null);
      URL.revokeObjectURL(url);
    };
    img.onerror = () => setError('Could not read that image.');
    img.src = url;
  }, []);

  // Paste a screenshot straight from the clipboard — the fastest path from
  // "thing on the internet I can't read" to a corrected view.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items || []).find(i => i.type.startsWith('image/'));
      const file = item?.getAsFile();
      if (file) {
        e.preventDefault();
        loadFile(file);
        setSourceName('pasted-screenshot');
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [loadFile]);

  // Decode source → cached ImageData at capped resolution
  useEffect(() => {
    if (!source) { sourceDataRef.current = null; return; }
    const sw = source.width, sh = source.height;
    const scale = Math.min(1, MAX_DIMENSION / Math.max(sw, sh));
    const w = Math.max(1, Math.round(sw * scale));
    const h = Math.max(1, Math.round(sh * scale));
    const off = document.createElement('canvas');
    off.width = w; off.height = h;
    const ctx = off.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(source, 0, 0, w, h);
    sourceDataRef.current = ctx.getImageData(0, 0, w, h);
    setDivider(50);
    setPicks([]);
  }, [source]);

  // Re-render both panes whenever the profile or view mode changes
  useEffect(() => {
    const src = sourceDataRef.current;
    const before = beforeCanvasRef.current;
    const after = afterCanvasRef.current;
    if (!src || !before || !after) return;

    const { width: w, height: h } = src;
    before.width = w; before.height = h;
    after.width = w; after.height = h;

    const beforeData = new ImageData(new Uint8ClampedArray(src.data), w, h);
    const afterData = new ImageData(new Uint8ClampedArray(src.data), w, h);

    daltonizeImageData(afterData.data, cvdType, severity, strength);
    if (simulateView) {
      simulateImageData(beforeData.data, cvdType, severity);
      simulateImageData(afterData.data, cvdType, severity);
    }

    before.getContext('2d')!.putImageData(beforeData, 0, 0);
    after.getContext('2d')!.putImageData(afterData, 0, 0);
  }, [source, cvdType, severity, strength, simulateView]);

  const updateDivider = useCallback((clientX: number) => {
    const rect = compareRef.current?.getBoundingClientRect();
    if (!rect) return;
    setDivider(Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)));
  }, []);

  // Where the image actually sits inside the compare box (object-contain).
  const measure = useCallback(() => {
    const el = compareRef.current, src = sourceDataRef.current;
    if (!el || !src) return;
    const r = el.getBoundingClientRect();
    const scale = Math.min(r.width / src.width, r.height / src.height);
    const width = src.width * scale, height = src.height * scale;
    setBox({ left: (r.width - width) / 2, top: (r.height - height) / 2, width, height });
  }, []);

  useEffect(() => {
    const el = compareRef.current;
    if (!el) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [source, measure]);

  const toImage = useCallback((clientX: number, clientY: number) => {
    const el = compareRef.current;
    if (!el || !box.width) return null;
    const r = el.getBoundingClientRect();
    const x = clientX - r.left, y = clientY - r.top;
    const u = (x - box.left) / box.width, v = (y - box.top) / box.height;
    if (u < 0 || u > 1 || v < 0 || v > 1) return null;
    return { x, y, u, v };
  }, [box]);

  // Average a 3×3 patch of the original image so one noisy pixel or a
  // sparkle fleck edge doesn't decide the name.
  const sampleAt = useCallback((u: number, v: number) => {
    const src = sourceDataRef.current;
    if (!src) return null;
    const cx = Math.min(src.width - 1, Math.floor(u * src.width));
    const cy = Math.min(src.height - 1, Math.floor(v * src.height));
    let r = 0, g = 0, b = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= src.width || y >= src.height) continue;
      const i = (y * src.width + x) * 4;
      r += src.data[i]; g += src.data[i + 1]; b += src.data[i + 2]; n++;
    }
    return describeColor(r / n, g / n, b / n);
  }, []);

  // Draw the magnifier from the original pixels around the cursor.
  useEffect(() => {
    const c = loupeRef.current, src = sourceDataRef.current;
    if (!c || !src || !hover) return;
    const ctx = c.getContext('2d')!;
    const cx = Math.floor(hover.u * src.width), cy = Math.floor(hover.v * src.height);
    const half = Math.floor(LOUPE_PX / 2), cell = LOUPE_SIZE / LOUPE_PX;
    for (let dy = -half; dy <= half; dy++) for (let dx = -half; dx <= half; dx++) {
      const x = Math.min(src.width - 1, Math.max(0, cx + dx));
      const y = Math.min(src.height - 1, Math.max(0, cy + dy));
      const i = (y * src.width + x) * 4;
      ctx.fillStyle = `rgb(${src.data[i]},${src.data[i + 1]},${src.data[i + 2]})`;
      ctx.fillRect((dx + half) * cell, (dy + half) * cell, Math.ceil(cell), Math.ceil(cell));
    }
    // Center cell outlined black-then-white so it shows on any color.
    const o = half * cell;
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#000'; ctx.strokeRect(o - 1, o - 1, cell + 2, cell + 2);
    ctx.strokeStyle = '#fff'; ctx.strokeRect(o - 3, o - 3, cell + 6, cell + 6);
  }, [hover]);

  const addPick = useCallback((clientX: number, clientY: number) => {
    const p = toImage(clientX, clientY);
    if (!p) return;
    const info = sampleAt(p.u, p.v);
    if (!info) return;
    setPicks(prev => [...prev, { id: ++pickId.current, u: p.u, v: p.v, info }].slice(-MAX_PICKS));
  }, [toImage, sampleAt]);

  useEffect(() => {
    if (!nameMode) { setHover(null); return; }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setNameMode(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nameMode]);

  useEffect(() => {
    if (!isDragging) return;
    const move = (e: PointerEvent) => updateDivider(e.clientX);
    const up = () => setIsDragging(false);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [isDragging, updateDivider]);

  const handleDownload = () => {
    const src = sourceDataRef.current;
    if (!src) return;
    const out = document.createElement('canvas');
    out.width = src.width; out.height = src.height;
    const data = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
    daltonizeImageData(data.data, cvdType, severity, strength);
    out.getContext('2d')!.putImageData(data, 0, 0);
    const a = document.createElement('a');
    a.download = `${sourceName}-corrected-${cvdType}.png`;
    a.href = out.toDataURL('image/png');
    a.click();
  };

  return (
    <div className={`flex flex-col gap-6 p-6 rounded-none border border-zinc-800 retro-shadow ${panel} min-h-[600px]`}>
      {/* Header — elevated so the Simulate info tooltip floats above the
          comparison grid / controls that follow it in the layout. */}
      <div className="relative z-40 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 flex items-center justify-center ${isDarkMode ? 'bg-zinc-800 text-zinc-100' : 'bg-zinc-900 text-white'}`}>
            <Glasses size={15} />
          </div>
          <div>
            <h2 className={`text-xs font-black uppercase tracking-widest ${strong}`}>Vision Lens</h2>
            <p className={`text-[10px] font-medium ${muted}`}>Recolor any image so the differences you can't see become ones you can.</p>
          </div>
        </div>
        {source && !cameraOn && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => { setCameraOn(true); setNameMode(false); }}
              className={`flex items-center gap-2 px-3 py-1.5 text-[9px] font-black uppercase tracking-widest border transition-colors ${
                isDarkMode ? 'border-zinc-500 text-stone-200 hover:bg-[#2A241E]' : 'border-zinc-800 text-zinc-900 hover:bg-zinc-100'
              }`}
              title="Point your camera at something and hear its color name live"
            >
              <Camera size={12} />
              Camera
            </button>
            <button
              onClick={() => setNameMode(v => !v)}
              aria-pressed={nameMode}
              className={`flex items-center gap-2 px-3 py-1.5 text-[9px] font-black uppercase tracking-widest border transition-colors ${
                nameMode
                  ? 'bg-zinc-900 text-white border-zinc-900'
                  : isDarkMode ? 'border-zinc-500 text-stone-200 hover:bg-[#2A241E]' : 'border-zinc-800 text-zinc-900 hover:bg-zinc-100'
              }`}
              title="Click anywhere on the image to hear what a color is called"
            >
              <Pipette size={12} />
              {nameMode ? 'Naming colors · Esc to stop' : 'Name a color'}
            </button>
            {/* Simulate toggle — this is a key part of the tool, so it reads
                blue (not neutral) whether on or off, and turns solid blue when
                active to signal it's doing something. */}
            <button
              onClick={() => setSimulateView(v => !v)}
              className={`flex items-center gap-2 px-3 py-1.5 text-[9px] font-black uppercase tracking-widest border transition-colors ${
                simulateView
                  ? 'bg-[#2855A8] text-white border-[#2855A8]'
                  : isDarkMode ? 'border-[#4C7BC4] text-[#9CC0EE] hover:bg-[#22304A]' : 'border-[#2855A8] text-[#2855A8] hover:bg-[#EEF2FF]'
              }`}
              title={`Simulate ${CB_LABELS[cvdType]} on both panes — see how someone with it perceives the image, and that the correction still pulls the colors apart`}
            >
              <Eye size={12} />
              {simulateView ? 'Simulating ' + CB_LABELS[cvdType] : 'Simulate ' + CB_LABELS[cvdType]}
            </button>
            {/* What Simulate does, in plain language — hover or focus to read. */}
            <div className="relative group">
              <button
                type="button"
                aria-label="How the Simulate view works"
                className={`flex items-center justify-center w-7 h-7 border transition-colors ${isDarkMode ? 'border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-400' : 'border-zinc-300 text-zinc-500 hover:text-black hover:border-zinc-700'}`}
              >
                <Info size={13} />
              </button>
              <div
                role="tooltip"
                className={`pointer-events-none absolute right-0 top-full mt-2 z-30 w-64 p-3 text-[10px] font-medium leading-relaxed normal-case border retro-shadow opacity-0 translate-y-1 transition-all duration-150 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 ${isDarkMode ? 'bg-[#221E18] border-zinc-700 text-stone-300' : 'bg-white border-zinc-300 text-[#2C2418]'}`}
              >
                Puts a colorblindness filter over <b>both</b> sides at once, so you see the before and after through that vision.
                <span className="block mt-1.5"><b>Left</b> — colors blend together. <b>Right</b> — the correction pulls them apart.</span>
                <span className="block mt-1.5">Turn it off to see the true colors again.</span>
              </div>
            </div>
            <button
              onClick={handleDownload}
              className={`flex items-center gap-2 px-3 py-1.5 text-[9px] font-black uppercase tracking-widest border border-zinc-800 transition-colors ${
                isDarkMode ? 'bg-[#2A241E] text-stone-300 hover:bg-[#2855A8] hover:text-white' : 'bg-stone-100 text-[#2C2418] hover:bg-[#2855A8] hover:text-white'
              }`}
            >
              <Download size={12} />
              Download
            </button>
            <button
              onClick={() => { setSource(null); setError(null); }}
              className={`p-1.5 border border-zinc-800 transition-colors ${isDarkMode ? 'text-stone-400 hover:text-white' : 'text-zinc-500 hover:text-black'}`}
              title="Clear image"
            >
              <X size={12} />
            </button>
          </div>
        )}
      </div>

      {/* Image (or dropzone) alongside controls — side-by-side at lg: so both
          are visible at once instead of stacking the controls below a tall
          image, which forced scrolling back and forth between them. */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-4 items-start">
        {cameraOn ? (
          <CameraLens
            isDarkMode={isDarkMode}
            cvdType={cvdType}
            severity={severity}
            strength={strength}
            onFreeze={frame => {
              setSource(frame);
              setSourceName('camera-frame');
              setCameraOn(false);
              setNameMode(true);
            }}
            onClose={() => setCameraOn(false)}
          />
        ) : !source ? (
          <div
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              e.preventDefault();
              const file = e.dataTransfer.files?.[0];
              if (file) loadFile(file);
            }}
            className={`flex flex-col items-center justify-center gap-4 border-2 border-dashed ${isDarkMode ? 'border-zinc-700' : 'border-zinc-400'} p-12 min-h-[260px] lg:min-h-[420px]`}
          >
            <Upload size={28} className={muted} />
            <div className="text-center space-y-1">
              <p className={`text-sm font-black uppercase tracking-widest ${strong}`}>Drop a screenshot or image</p>
              <p className={`text-[11px] font-medium ${muted} flex items-center gap-1.5 justify-center`}>
                <Clipboard size={11} /> or paste one from your clipboard (⌘V)
              </p>
            </div>
            {error && <p className="text-xs font-bold text-red-500">{error}</p>}
            <div className="flex gap-2">
              <button
                onClick={() => fileInputRef.current?.click()}
                className={`px-4 py-2 text-[10px] font-black uppercase tracking-widest border border-zinc-800 transition-colors ${
                  isDarkMode ? 'bg-[#2A241E] text-stone-200 hover:bg-[#2855A8] hover:text-white' : 'bg-stone-100 text-[#2C2418] hover:bg-[#2855A8] hover:text-white'
                }`}
              >
                Browse Files
              </button>
              <button
                onClick={() => { setSource(drawSampleChart()); setSourceName('test-chart'); }}
                className={`flex items-center gap-2 px-4 py-2 text-[10px] font-black uppercase tracking-widest border border-zinc-800 transition-colors ${
                  isDarkMode ? 'text-stone-300 hover:bg-[#2A241E]' : 'text-[#2C2418] hover:bg-zinc-900 hover:text-white'
                }`}
              >
                <Wand2 size={12} />
                Try Test Chart
              </button>
              <button
                onClick={() => setCameraOn(true)}
                className={`flex items-center gap-2 px-4 py-2 text-[10px] font-black uppercase tracking-widest border border-zinc-800 transition-colors ${
                  isDarkMode ? 'text-stone-300 hover:bg-[#2A241E]' : 'text-[#2C2418] hover:bg-zinc-900 hover:text-white'
                }`}
              >
                <Camera size={12} />
                Use Camera
              </button>
            </div>
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) loadFile(f); }} />
          </div>
        ) : (
          <div className="space-y-2">
            <div
              ref={compareRef}
              className={`relative w-full h-[30vh] max-h-[300px] lg:h-[55vh] lg:max-h-[520px] min-h-[180px] border border-zinc-800 overflow-hidden select-none touch-none ${nameMode ? 'cursor-crosshair' : 'cursor-ew-resize'} ${isDarkMode ? 'bg-black' : 'bg-zinc-100'}`}
              onPointerDown={e => {
                if (nameMode) { addPick(e.clientX, e.clientY); return; }
                setIsDragging(true); updateDivider(e.clientX);
              }}
              onPointerMove={e => { if (nameMode) setHover(toImage(e.clientX, e.clientY)); }}
              onPointerLeave={() => setHover(null)}
            >
              <canvas ref={beforeCanvasRef} className="block w-full h-full object-contain" />
              <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${divider}%)` }}>
                <canvas ref={afterCanvasRef} className="block w-full h-full object-contain" />
              </div>
              {/* Divider handle */}
              <div className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.6)]" style={{ left: `${divider}%` }}>
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-7 h-7 bg-white border-2 border-zinc-900 flex items-center justify-center">
                  <Sliders size={12} className="text-zinc-900 rotate-90" />
                </div>
              </div>
              {/* Named-color pins, numbered to match the list below */}
              {picks.map((p, i) => (
                <span
                  key={p.id}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center text-[10px] font-black bg-white text-zinc-900 border-2 border-zinc-900 pointer-events-none"
                  style={{ left: box.left + p.u * box.width, top: box.top + p.v * box.height }}
                >
                  {i + 1}
                </span>
              ))}
              {/* Magnifier: original pixels, so small details like a sparkle fleck can be aimed at */}
              {nameMode && hover && (
                <div
                  className="absolute pointer-events-none border-2 border-zinc-900 bg-white retro-shadow"
                  style={{
                    left: Math.min(hover.x + 18, (compareRef.current?.clientWidth ?? 0) - LOUPE_SIZE - 8),
                    top: Math.max(8, hover.y - LOUPE_SIZE - 18),
                  }}
                >
                  <canvas ref={loupeRef} width={LOUPE_SIZE} height={LOUPE_SIZE} className="block" style={{ imageRendering: 'pixelated' }} />
                  {(() => { const d = sampleAt(hover.u, hover.v); return d && (
                    <div className="px-2 py-1 text-[10px] font-black text-zinc-900 border-t-2 border-zinc-900" style={{ width: LOUPE_SIZE }}>
                      {d.name}
                    </div>
                  ); })()}
                </div>
              )}
              {/* Pane labels */}
              <span className="absolute top-2 left-2 px-2 py-1 text-[9px] font-black uppercase tracking-widest bg-black/70 text-white pointer-events-none">
                {simulateView ? 'Original · ' + CB_LABELS[cvdType] + ' view' : 'Original'}
              </span>
              <span className="absolute top-2 right-2 px-2 py-1 text-[9px] font-black uppercase tracking-widest bg-[#2855A8] text-white pointer-events-none">
                {simulateView ? 'Corrected · ' + CB_LABELS[cvdType] + ' view' : 'Corrected'}
              </span>
            </div>
            <p className={`text-[10px] font-medium ${muted}`}>
              {simulateView
                ? `Both sides are simulated as someone with ${CB_LABELS[cvdType].toLowerCase()} would perceive them — left uncorrected, right recolored. Drag the divider to compare.`
                : `Drag the divider to compare. Left is untouched; right is recolored for ${CB_LABELS[cvdType].toLowerCase()}.`}
            </p>
            {(nameMode || picks.length > 0) && (
              <div className={`p-3 border border-zinc-800 ${inner}`} aria-live="polite">
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-[10px] font-black uppercase tracking-widest ${strong}`}>Named colors</span>
                  {picks.length > 0 && (
                    <button onClick={() => setPicks([])} className={`text-[9px] font-black uppercase tracking-widest underline ${muted}`}>Clear</button>
                  )}
                </div>
                {picks.length === 0 ? (
                  <p className={`text-[11px] font-medium ${muted}`}>Click anywhere on the image. You’ll get the color’s name from the original image, whichever side you click.</p>
                ) : (
                  <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {picks.map((p, i) => (
                      <li key={p.id} className="flex items-center gap-3">
                        <span className={`w-5 text-[10px] font-black ${strong}`}>{i + 1}</span>
                        <span className="w-9 h-9 shrink-0 border border-zinc-800" style={{ background: p.info.hex }} />
                        <span className="min-w-0">
                          <span className={`block text-sm font-black leading-tight ${strong}`}>{p.info.name}</span>
                          <span className={`block text-[11px] font-medium ${muted}`}>{p.info.family} · <span className="font-mono">{p.info.hex}</span></span>
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}
          </div>
        )}

        {/* Controls */}
        <div className="space-y-4">
        {/* Vision type */}
        <div className={`p-4 border border-zinc-800 ${inner} space-y-3`}>
          <div className="flex items-center justify-between">
            <span className={`text-[10px] font-black uppercase tracking-widest ${strong}`}>Vision Type</span>
            {activeProfile && (
              cvdType === activeProfile.type && Math.abs(severity - activeProfile.severity) < 0.01 ? (
                <span className={`text-[8px] font-black uppercase tracking-widest px-2 py-0.5 ${isDarkMode ? 'bg-green-900/40 text-green-300' : 'bg-green-100 text-green-800'}`}>
                  ✓ My Profile
                </span>
              ) : (
                <button
                  onClick={() => { setCvdType(activeProfile.type); setSeverity(activeProfile.severity); }}
                  className={`text-[8px] font-black uppercase tracking-widest px-2 py-0.5 border transition-colors ${
                    isDarkMode ? 'border-zinc-600 text-stone-300 hover:border-zinc-300' : 'border-zinc-400 text-zinc-600 hover:border-zinc-800 hover:text-zinc-900'
                  }`}
                >
                  Use My Profile
                </button>
              )
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {CVD_TYPES.map(type => (
              <button
                key={type}
                onClick={() => setCvdType(type)}
                className={`py-2 px-2 text-[9px] font-black uppercase tracking-wider border transition-colors ${
                  cvdType === type
                    ? isDarkMode ? 'bg-zinc-100 text-zinc-900 border-zinc-100' : 'bg-zinc-900 text-white border-zinc-900'
                    : isDarkMode ? 'border-zinc-700 text-zinc-400 hover:border-zinc-400' : 'border-zinc-300 text-zinc-500 hover:border-zinc-700'
                }`}
              >
                {CB_LABELS[type]}
              </button>
            ))}
          </div>
          <p className={`text-[10px] leading-relaxed font-medium ${muted}`}>{CB_DESCRIPTIONS[cvdType]}</p>
          <AnimatePresence>
            {cvdType === 'achromatopsia' && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className={`flex items-start gap-2 p-2.5 border border-dashed ${isDarkMode ? 'border-zinc-700' : 'border-zinc-400'}`}
              >
                <Info size={12} className="shrink-0 mt-0.5 text-blue-400" />
                <p className={`text-[10px] leading-relaxed font-medium ${muted}`}>
                  With no surviving hue channel, correction here encodes hue as brightness:
                  warm colors lighten, cool colors darken, so different colors stop reading as identical greys.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Severity + strength */}
        <div className={`p-4 border border-zinc-800 ${inner} space-y-4`}>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-black uppercase tracking-widest ${strong}`}>Severity</span>
              <span className={`text-[10px] font-mono font-bold ${muted}`}>{Math.round(severity * 100)}%</span>
            </div>
            <div className="flex gap-1.5">
              {SEVERITY_PRESETS.map(p => (
                <button
                  key={p.label}
                  onClick={() => setSeverity(p.value)}
                  className={`flex-1 py-1.5 text-[9px] font-black uppercase tracking-wider border transition-colors ${
                    Math.abs(severity - p.value) < 0.01
                      ? isDarkMode ? 'bg-zinc-100 text-zinc-900 border-zinc-100' : 'bg-zinc-900 text-white border-zinc-900'
                      : isDarkMode ? 'border-zinc-700 text-zinc-400 hover:border-zinc-400' : 'border-zinc-300 text-zinc-500 hover:border-zinc-700'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <input
              type="range" min="0.05" max="1" step="0.01"
              value={severity}
              onChange={e => setSeverity(parseFloat(e.target.value))}
              className={`w-full h-1.5 rounded-none appearance-none cursor-pointer ${isDarkMode ? 'accent-zinc-100' : 'accent-zinc-900'}`}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-black uppercase tracking-widest ${strong}`}>Correction Strength</span>
              <span className={`text-[10px] font-mono font-bold ${muted}`}>{Math.round(strength * 100)}%</span>
            </div>
            <input
              type="range" min="0" max="1.5" step="0.05"
              value={strength}
              onChange={e => setStrength(parseFloat(e.target.value))}
              className={`w-full h-1.5 rounded-none appearance-none cursor-pointer ${isDarkMode ? 'accent-zinc-100' : 'accent-zinc-900'}`}
            />
            <p className={`text-[10px] leading-relaxed font-medium ${muted}`}>
              Higher strength separates confusable colors harder at the cost of natural-looking hues.
              Values past 100% overdrive the shift.
            </p>
          </div>
        </div>
        </div>
      </div>

      <div className="flex items-start gap-3 pt-4 border-t border-zinc-800">
        <div className={`p-1.5 shrink-0 ${isDarkMode ? 'bg-blue-900/30 text-blue-300' : 'bg-blue-100 text-blue-700'}`}>
          <Info size={16} />
        </div>
        <p className={`text-[10px] leading-relaxed ${muted}`}>
          Simulation uses the physiologically-based Machado et&nbsp;al. (2009) model applied in linear RGB.
          Correction redistributes the color information your cone response misses into channels it keeps —
          set your type and severity, then tune strength until the confusable pairs in the test chart pull apart.
        </p>
      </div>
    </div>
  );
};
