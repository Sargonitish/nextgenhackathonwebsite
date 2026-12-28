'use client';

import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { SwitchCamera } from 'lucide-react';

interface CheckinScannerProps {
  onScan: (decodedText: string) => void;
  isActive: boolean;
}

const SCAN_COOLDOWN_MS = 1500;

export default function CheckinScanner({ onScan, isActive }: CheckinScannerProps) {
  const [cameras, setCameras] = useState<any[]>([]);
  const [currentCameraIndex, setCurrentCameraIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const onScanRef = useRef(onScan);
  const opChainRef = useRef<Promise<void>>(Promise.resolve());
  const lastScanRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const scannerContainerId = 'qr-reader-container';

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    let mounted = true;
    async function initCameras() {
      try {
        const devices = await Html5Qrcode.getCameras();
        if (!mounted) return;
        if (devices && devices.length > 0) {
          setCameras(devices);
          const backIndex = devices.findIndex(
            (d) =>
              d.label.toLowerCase().includes('back') ||
              d.label.toLowerCase().includes('rear')
          );
          setCurrentCameraIndex(backIndex !== -1 ? backIndex : 0);
        } else {
          setError('No camera detected on this device.');
        }
      } catch {
        if (mounted) {
          setError('Camera permission denied or camera not accessible.');
        }
      }
    }
    initCameras();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const stopActiveInstance = async () => {
      const current = scannerRef.current;
      scannerRef.current = null;
      if (!current) return;
      try {
        if (current.isScanning) {
          await current.stop();
        }
      } catch {}
      try {
        current.clear();
      } catch {}
    };

    if (!isActive || cameras.length === 0) {
      opChainRef.current = opChainRef.current.then(stopActiveInstance).catch(() => {});
      return;
    }

    const cameraId = cameras[currentCameraIndex]?.id;
    if (!cameraId) return;

    let cancelled = false;

    const startInstance = async () => {
      await stopActiveInstance();
      if (cancelled) return;

      const html5QrCode = new Html5Qrcode(scannerContainerId, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
      });
      scannerRef.current = html5QrCode;

      try {
        await html5QrCode.start(
          cameraId,
          {
            fps: 10,
            qrbox: { width: 250, height: 250 },
            aspectRatio: 1.0,
          },
          (decodedText) => {
            if (cancelled) return;
            const now = Date.now();
            if (
              now - lastScanRef.current.at < SCAN_COOLDOWN_MS &&
              (lastScanRef.current.text === decodedText || now - lastScanRef.current.at < 800)
            ) {
              return;
            }
            lastScanRef.current = { text: decodedText, at: now };
            onScanRef.current(decodedText);
          },
          () => {
            // Frame scan error (normal during searching for QR)
          }
        );

        if (cancelled) {
          try {
            if (html5QrCode.isScanning) {
              await html5QrCode.stop();
            }
          } catch {}
          try {
            html5QrCode.clear();
          } catch {}
          if (scannerRef.current === html5QrCode) {
            scannerRef.current = null;
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Html5Qrcode start error:', err);
        }
        try {
          html5QrCode.clear();
        } catch {}
        if (scannerRef.current === html5QrCode) {
          scannerRef.current = null;
        }
      }
    };

    opChainRef.current = opChainRef.current.then(startInstance).catch(() => {});

    return () => {
      cancelled = true;
      opChainRef.current = opChainRef.current.then(stopActiveInstance).catch(() => {});
    };
  }, [isActive, currentCameraIndex, cameras]);

  const handleSwitchCamera = () => {
    if (cameras.length > 1) {
      setCurrentCameraIndex((prev) => (prev + 1) % cameras.length);
    }
  };

  return (
    <div className="relative w-full max-w-sm mx-auto flex flex-col items-center">
      {error ? (
        <div className="p-6 rounded-2xl border border-red-500/30 bg-red-500/10 text-red-400 font-mono text-xs text-center">
          {error}
        </div>
      ) : (
        <div className="relative w-full aspect-square rounded-2xl overflow-hidden border border-primary/40 bg-black/80 shadow-2xl">
          <div id={scannerContainerId} className="w-full h-full" />

          {/* Scanner Overlay Guide */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-56 h-56 rounded-2xl border-2 border-primary/60 shadow-[0_0_20px_rgba(0,255,157,0.2)] animate-pulse" />
          </div>

          {/* Switch Camera Button */}
          {cameras.length > 1 && (
            <button
              type="button"
              onClick={handleSwitchCamera}
              className="absolute bottom-3 right-3 p-2 rounded-xl bg-black/70 border border-white/20 text-white font-mono text-xs flex items-center gap-1.5 hover:bg-black"
            >
              <SwitchCamera className="w-4 h-4" />
              <span>Flip</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
