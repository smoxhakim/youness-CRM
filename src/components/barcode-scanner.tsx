'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Full-screen camera barcode scanner. Load it through <ScanButton>, which
 * imports this file only when the overlay opens, so neither it nor the
 * fallback decoder lands in the main bundle.
 *
 * Decoding: the browser's own BarcodeDetector when it supports every format
 * we need (Android Chrome), otherwise the `barcode-detector` ponyfill, which
 * runs ZXing-C++ compiled to WebAssembly (iOS Safari, desktop Firefox). The
 * .wasm file is bundled and served from this app, never from a CDN.
 */

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'code_128', 'code_39', 'qr_code'] as const;
const REPEAT_WINDOW_MS = 2000;
const SCAN_INTERVAL_MS = 120;

type Detector = { detect(source: HTMLVideoElement): Promise<Array<{ rawValue: string }>> };
type NativeDetectorClass = {
  new (options: { formats: string[] }): Detector;
  getSupportedFormats(): Promise<string[]>;
};

async function createDetector(): Promise<Detector> {
  const Native = (globalThis as { BarcodeDetector?: NativeDetectorClass }).BarcodeDetector;
  if (Native?.getSupportedFormats) {
    try {
      const supported = await Native.getSupportedFormats();
      if (FORMATS.every((f) => supported.includes(f))) return new Native({ formats: [...FORMATS] });
    } catch {
      // Fall through to the WebAssembly decoder.
    }
  }

  const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill');
  // Bundled by webpack as a hashed static asset of this app.
  const wasmUrl = new URL('zxing-wasm/reader/zxing_reader.wasm', import.meta.url).href;
  await prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path)
    },
    fireImmediately: true
  });
  return new BarcodeDetector({ formats: [...FORMATS] });
}

type Phase = 'starting' | 'scanning' | 'manual';

export type BarcodeScannerProps = {
  /** Called once per distinct code; repeats of the same code within ~2s are ignored. */
  onDetected: (code: string) => void;
  onClose: () => void;
  title?: string;
};

export default function BarcodeScanner({ onDetected, onClose, title = 'Scan barcode' }: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastRead = useRef<{ code: string; at: number } | null>(null);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  const [phase, setPhase] = useState<Phase>('starting');
  const [problem, setProblem] = useState<string | null>(null);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [typed, setTyped] = useState('');

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const report = useCallback((raw: string) => {
    const code = raw.trim();
    if (!code) return;
    const now = Date.now();
    const last = lastRead.current;
    if (last && last.code === code && now - last.at < REPEAT_WINDOW_MS) return;
    lastRead.current = { code, at: now };
    navigator.vibrate?.(60);
    onDetectedRef.current(code);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setProblem('This browser cannot open the camera here. Type the code instead.');
        setPhase('manual');
        return;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
        });
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof DOMException ? err.name : '';
        setProblem(
          name === 'NotAllowedError' || name === 'SecurityError'
            ? 'Camera access was denied. Type the code instead, or allow the camera in your browser settings.'
            : name === 'NotFoundError' || name === 'OverconstrainedError'
              ? 'No camera found on this device. Type the code instead.'
              : 'The camera could not be started. Type the code instead.'
        );
        setPhase('manual');
        return;
      }

      // The overlay may have closed while the permission prompt was up.
      if (cancelled) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;

      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        // iOS can reject play() if interrupted; the stream still renders.
      }

      const [track] = stream.getVideoTracks();
      const caps = (track?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean };
      if (!cancelled) setTorchAvailable(Boolean(caps.torch));

      let detector: Detector;
      try {
        detector = await createDetector();
      } catch {
        if (cancelled) return;
        stopCamera();
        setProblem('The barcode reader failed to load. Type the code instead.');
        setPhase('manual');
        return;
      }
      if (cancelled) return;
      setPhase('scanning');

      const tick = async () => {
        if (cancelled) return;
        if (video.readyState >= 2 && video.videoWidth > 0) {
          try {
            const results = await detector.detect(video);
            if (!cancelled && results[0]?.rawValue) report(results[0].rawValue);
          } catch {
            // A single bad frame is not fatal.
          }
        }
        if (!cancelled) timer = setTimeout(tick, SCAN_INTERVAL_MS);
      };
      tick();
    }

    start();

    // Leaving the page (tab close, bfcache) must release the camera too.
    const onPageHide = () => stopCamera();
    window.addEventListener('pagehide', onPageHide);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener('pagehide', onPageHide);
      stopCamera();
    };
  }, [report, stopCamera]);

  // Escape closes; the page behind must not scroll under the overlay.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      setTorchAvailable(false);
    }
  }

  function switchToManual() {
    stopCamera();
    setPhase('manual');
  }

  // Portalled to <body>: the scan button often sits inside a product <form>,
  // and a nested <form> here would submit (and reload) the outer one.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex flex-col bg-black text-white"
    >
      <div className="flex items-center justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <p className="font-cond text-[15px] font-bold uppercase tracking-[.06em]">{title}</p>
        <div className="flex items-center gap-2">
          {phase === 'scanning' && torchAvailable && (
            <button
              type="button"
              onClick={toggleTorch}
              aria-pressed={torchOn}
              className="touch-target rounded bg-white/15 px-4 text-sm font-semibold"
            >
              {torchOn ? 'Light off' : 'Light on'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="touch-target rounded bg-white/15 px-4 text-sm font-semibold"
          >
            Close
          </button>
        </div>
      </div>

      {phase !== 'manual' ? (
        <div className="relative flex-1 overflow-hidden">
          <video
            ref={videoRef}
            className="absolute inset-0 h-full w-full object-cover"
            playsInline
            muted
            autoPlay
          />
          {/* Aiming frame: the box-shadow dims everything outside it. */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative aspect-[3/2] w-[78%] max-w-md rounded-lg border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]">
              <div className="absolute inset-x-4 top-1/2 h-0.5 -translate-y-1/2 bg-accent opacity-80" />
            </div>
          </div>
          <p className="absolute inset-x-0 bottom-4 px-6 text-center text-sm text-white/85">
            {phase === 'starting' ? 'Starting camera…' : 'Hold the barcode inside the frame'}
          </p>
        </div>
      ) : (
        <div className="flex flex-1 items-start justify-center overflow-y-auto p-4">
          <form
            className="w-full max-w-md space-y-3 rounded border border-line bg-panel p-4 text-ink"
            onSubmit={(e) => {
              e.preventDefault();
              // React events bubble through portals to the outer form too.
              e.stopPropagation();
              const code = typed.trim();
              if (!code) return;
              lastRead.current = null;
              report(code);
              setTyped('');
            }}
          >
            {problem && <p className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">{problem}</p>}
            <label htmlFor="typed-barcode" className="block text-sm font-medium text-ink">Barcode</label>
            <input
              id="typed-barcode"
              className="field"
              inputMode="text"
              autoComplete="off"
              autoCapitalize="off"
              autoFocus
              placeholder="Type or paste the code"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
            <button type="submit" className="btn-primary w-full" disabled={!typed.trim()}>
              Use this code
            </button>
          </form>
        </div>
      )}

      {phase !== 'manual' && (
        <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={switchToManual}
            className="touch-target w-full rounded bg-white/15 px-4 text-sm font-semibold"
          >
            Type the code instead
          </button>
        </div>
      )}
    </div>,
    document.body
  );
}
