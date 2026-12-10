import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Camera, Snowflake, X, Eye, EyeOff } from 'lucide-react';
import { CVDType, assistMatrixValues } from '../cvd';
import { describeColor, ColorDescription } from '../colorNaming';

/**
 * Live camera for Vision Lens: point a phone at a shirt, a jersey, a drum,
 * and the name of the color under the crosshair updates as you move. Tap to
 * move the crosshair. The view can show the correction live (an SVG filter on
 * the video, so it's free), but the name always comes from the raw camera
 * pixels. Freeze turns the current frame into a still for the regular lens.
 *
 * Frames never leave the device: they're drawn to a canvas for sampling and
 * thrown away.
 */

interface CameraLensProps {
  isDarkMode: boolean;
  cvdType: CVDType;
  severity: number;
  strength: number;
  onFreeze: (frame: HTMLCanvasElement) => void;
  onClose: () => void;
}

const SAMPLE_MS = 200;
const PATCH = 5; // pixels averaged around the crosshair

export const CameraLens: React.FC<CameraLensProps> = ({ isDarkMode, cvdType, severity, strength, onFreeze, onClose }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const sampleCanvas = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<'starting' | 'live' | 'error'>('starting');
  const [errorTitle, setErrorTitle] = useState('');
  const [errorText, setErrorText] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [corrected, setCorrected] = useState(false);
  const [point, setPoint] = useState({ u: 0.5, v: 0.5 });
  const [info, setInfo] = useState<ColorDescription | null>(null);
  const [frame, setFrame] = useState({ left: 0, top: 0, width: 0, height: 0 });

  const muted = isDarkMode ? 'text-stone-300' : 'text-[#2C2418]';
  const strong = isDarkMode ? 'text-[#FFFCF0]' : 'text-[#1A1A1A]';

  // Start the rear camera; stop every track when the lens closes.
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setErrorTitle('Camera not available here');
        setErrorText('Open this page in Chrome or Safari.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
        const v = videoRef.current!;
        v.srcObject = stream;
        await v.play();
        setStatus('live');
      } catch (e) {
        const name = (e as DOMException)?.name;
        setStatus('error');
        if (name === 'NotAllowedError') {
          setErrorTitle('Camera is blocked');
          setErrorText('Allow camera access for this site in your browser, then try again.');
        } else if (name === 'NotFoundError') {
          setErrorTitle('No camera found');
          setErrorText('This device doesn’t have a camera ISHI Q can use.');
        } else {
          setErrorTitle('Camera didn’t start');
          setErrorText('Close any other app using the camera, then try again.');
        }
      }
    })();
    return () => { cancelled = true; stream?.getTracks().forEach(t => t.stop()); };
  }, [attempt]);

  // Where the video actually sits inside its box (object-contain).
  const measure = useCallback(() => {
    const v = videoRef.current, box = boxRef.current;
    if (!v || !box || !v.videoWidth) return;
    const r = box.getBoundingClientRect();
    const scale = Math.min(r.width / v.videoWidth, r.height / v.videoHeight);
    const width = v.videoWidth * scale, height = v.videoHeight * scale;
    setFrame({ left: (r.width - width) / 2, top: (r.height - height) / 2, width, height });
  }, []);

  useEffect(() => {
    if (status !== 'live') return;
    measure();
    const ro = new ResizeObserver(measure);
    if (boxRef.current) ro.observe(boxRef.current);
    const v = videoRef.current;
    v?.addEventListener('resize', measure);
    return () => { ro.disconnect(); v?.removeEventListener('resize', measure); };
  }, [status, measure]);

  // Name the color under the crosshair a few times a second, from raw pixels.
  useEffect(() => {
    if (status !== 'live') return;
    const id = window.setInterval(() => {
      const v = videoRef.current;
      if (!v || !v.videoWidth) return;
      if (!sampleCanvas.current) {
        sampleCanvas.current = document.createElement('canvas');
        sampleCanvas.current.width = PATCH; sampleCanvas.current.height = PATCH;
      }
      const ctx = sampleCanvas.current.getContext('2d', { willReadFrequently: true })!;
      const sx = Math.round(point.u * v.videoWidth) - Math.floor(PATCH / 2);
      const sy = Math.round(point.v * v.videoHeight) - Math.floor(PATCH / 2);
      ctx.drawImage(v, sx, sy, PATCH, PATCH, 0, 0, PATCH, PATCH);
      const d = ctx.getImageData(0, 0, PATCH, PATCH).data;
      let r = 0, g = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
      const n = d.length / 4;
      setInfo(describeColor(r / n, g / n, b / n));
    }, SAMPLE_MS);
    return () => window.clearInterval(id);
  }, [status, point]);

  const onPointerDown = (e: React.PointerEvent) => {
    const box = boxRef.current;
    if (!box || !frame.width) return;
    const r = box.getBoundingClientRect();
    const u = (e.clientX - r.left - frame.left) / frame.width;
    const v = (e.clientY - r.top - frame.top) / frame.height;
    if (u < 0 || u > 1 || v < 0 || v > 1) return;
    setPoint({ u, v });
  };

  const freeze = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    onFreeze(c);
  };

  const btn = `flex items-center gap-2 px-3 py-2 text-[10px] font-black uppercase tracking-widest border transition-colors`;
  const btnIdle = isDarkMode ? 'border-zinc-500 text-stone-200 hover:bg-[#2A241E]' : 'border-zinc-800 text-zinc-900 hover:bg-zinc-100';

  return (
    <div className="space-y-2">
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <filter id="camera-assist" colorInterpolationFilters="linearRGB">
          <feColorMatrix type="matrix" values={assistMatrixValues(cvdType, severity, strength)} />
        </filter>
      </svg>

      <div
        ref={boxRef}
        onPointerDown={onPointerDown}
        className="relative w-full h-[60vh] max-h-[560px] min-h-[260px] border border-zinc-800 overflow-hidden select-none touch-none cursor-crosshair bg-black"
      >
        <video
          ref={videoRef}
          playsInline
          muted
          className="block w-full h-full object-contain"
          style={corrected ? { filter: 'url(#camera-assist)' } : undefined}
        />

        {status === 'starting' && (
          <p className="absolute inset-0 flex items-center justify-center text-xs font-black uppercase tracking-widest text-white">Starting camera…</p>
        )}
        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
            <Camera size={26} className="text-white" />
            <p className="text-base font-black text-white">{errorTitle}</p>
            <p className="text-sm font-medium text-white/90 max-w-xs">{errorText}</p>
            <button
              onClick={() => { setStatus('starting'); setAttempt(a => a + 1); }}
              className="mt-1 px-4 py-2 text-[10px] font-black uppercase tracking-widest bg-white text-zinc-900 border-2 border-white hover:bg-zinc-200"
            >
              Try again
            </button>
          </div>
        )}

        {status === 'live' && frame.width > 0 && (
          <span
            className="absolute pointer-events-none -translate-x-1/2 -translate-y-1/2 w-9 h-9 border-2 border-white shadow-[0_0_0_2px_rgba(0,0,0,0.8)]"
            style={{ left: frame.left + point.u * frame.width, top: frame.top + point.v * frame.height }}
            aria-hidden="true"
          />
        )}

        {status === 'live' && info && (
          <div className="absolute left-2 right-2 bottom-2 sm:left-3 sm:right-auto sm:bottom-3 flex items-center gap-3 p-3 bg-white text-zinc-900 border-2 border-zinc-900 retro-shadow" aria-live="polite">
            <span className="w-10 h-10 shrink-0 border-2 border-zinc-900" style={{ background: info.hex }} />
            <span className="min-w-0">
              <span className="block text-lg font-black leading-tight">{info.name}</span>
              <span className="block text-[11px] font-medium">{info.family} · <span className="font-mono">{info.hex}</span></span>
            </span>
          </div>
        )}

        <span className="absolute top-2 left-2 px-2 py-1 text-[9px] font-black uppercase tracking-widest bg-black/70 text-white pointer-events-none">
          {corrected ? 'Camera · corrected' : 'Camera · original'}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => setCorrected(c => !c)} aria-pressed={corrected} disabled={status !== 'live'}
          className={`${btn} ${corrected ? 'bg-[#2855A8] text-white border-[#2855A8]' : btnIdle} disabled:opacity-40`}>
          {corrected ? <EyeOff size={12} /> : <Eye size={12} />}
          {corrected ? 'Show original' : 'Show corrected'}
        </button>
        <button onClick={freeze} disabled={status !== 'live'} className={`${btn} ${btnIdle} disabled:opacity-40`}>
          <Snowflake size={12} /> Freeze frame
        </button>
        <button onClick={onClose} className={`${btn} ${btnIdle}`}>
          <X size={12} /> Close camera
        </button>
      </div>
      <p className={`text-[10px] font-medium ${muted}`}>
        Point at something and the name under the square updates as you move. Tap to move the square.
        The name always comes from the camera’s original colors. <span className={strong}>Frames stay on this device.</span>
      </p>
    </div>
  );
};
