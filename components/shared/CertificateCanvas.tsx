'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, FileText, Loader2 } from 'lucide-react';
import type { CertificateFieldKey, EventCertificateConfig, QrDesignConfig } from '@/db/schema';
import { normalizeQrDesign, renderVisualQrToPngDataUrlClient } from '@/lib/visualQr';

const CERT_FONTS_LINK_ID = 'hackx-cert-google-fonts';
const CERT_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@600;700&family=Inter:wght@600;700&family=Lora:wght@600;700&family=JetBrains+Mono:wght@600;700&display=swap';

function ensureCertFontsStylesheet() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(CERT_FONTS_LINK_ID)) return;
  const link = document.createElement('link');
  link.id = CERT_FONTS_LINK_ID;
  link.rel = 'stylesheet';
  link.href = CERT_FONTS_HREF;
  document.head.appendChild(link);
}

function resolveFontFamily(family: EventCertificateConfig['fontFamily']): string {
  switch (family) {
    case 'Inter':
      return '"Inter", sans-serif';
    case 'Lora':
      return '"Lora", serif';
    case 'JetBrains Mono':
      return '"JetBrains Mono", monospace';
    case 'Space Grotesk':
    default:
      return '"Space Grotesk", sans-serif';
  }
}

interface CertificateCanvasProps {
  config: EventCertificateConfig;
  participantName: string;
  fieldValues?: Partial<Record<CertificateFieldKey, string>>;
  verifyUrl?: string;
  fileBaseName?: string;
  placementMode?: 'name' | 'qr' | CertificateFieldKey | null;
  onPlaceCoordinate?: (xPercent: number, yPercent: number) => void;
  showDownloads?: boolean;
  onAfterDownload?: () => void | Promise<void>;
  qrDesign?: Partial<QrDesignConfig> | null;
  eventLogoUrl?: string | null;
}

function drawCenteredAutoFitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  xPercent: number,
  yPercent: number,
  baseFontSize: number,
  maxWidthPercent: number,
  color: string,
  fontFamily: string,
  canvasWidth: number,
  canvasHeight: number
) {
  const refScale = canvasWidth / 1920;
  let fontPx = Math.max(12, Math.round(baseFontSize * refScale));
  const minFontPx = Math.max(10, Math.round(14 * refScale));
  const maxWidthPx = (Math.min(95, Math.max(20, maxWidthPercent || 80)) / 100) * canvasWidth;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color || '#111827';

  while (fontPx > minFontPx) {
    ctx.font = `700 ${fontPx}px ${fontFamily}`;
    if (ctx.measureText(text).width <= maxWidthPx) {
      break;
    }
    fontPx -= 2;
  }
  ctx.font = `700 ${fontPx}px ${fontFamily}`;

  const x = (xPercent / 100) * canvasWidth;
  const y = (yPercent / 100) * canvasHeight;
  ctx.fillText(text, x, y);
}

export default function CertificateCanvas({
  config,
  participantName,
  fieldValues = {},
  verifyUrl,
  fileBaseName = 'certificate',
  placementMode = null,
  onPlaceCoordinate,
  showDownloads = false,
  onAfterDownload,
  qrDesign = null,
  eventLogoUrl = null,
}: CertificateCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendering, setRendering] = useState(false);
  const [exporting, setExporting] = useState<'png' | 'pdf' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function draw() {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (!config.templateUrl) {
        setReady(false);
        return;
      }

      setRendering(true);
      setError(null);

      try {
        ensureCertFontsStylesheet();
        await document.fonts.ready;
        const resolvedFamily = resolveFontFamily(config.fontFamily);
        try {
          await document.fonts.load(`700 48px ${resolvedFamily}`);
        } catch {
          // Ignore font load hint errors and rely on document.fonts.ready
        }

        const img = new Image();
        img.crossOrigin = 'anonymous';
        const srcUrl = config.templateUrl;

        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Failed to load certificate template image.'));
          img.src = srcUrl;
        });

        if (cancelled) return;

        const maxDim = 2400;
        const scale = img.naturalWidth > maxDim ? maxDim / img.naturalWidth : 1;
        const width = Math.max(1, Math.round(img.naturalWidth * scale));
        const height = Math.max(1, Math.round(img.naturalHeight * scale));

        canvas.width = width;
        canvas.height = height;
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        // Draw centered auto-fit participant name
        const displayName = (participantName || 'Participant Name').trim();
        drawCenteredAutoFitText(
          ctx,
          displayName,
          config.nameX ?? 50,
          config.nameY ?? 52,
          config.fontSize,
          config.maxWidthPercent || 80,
          config.fontColor || '#111827',
          resolvedFamily,
          width,
          height
        );

        // Draw any enabled additional participant fields (College Name, Team, Track, etc.)
        for (const field of config.extraFields || []) {
          if (!field.enabled) continue;
          const rawVal = (fieldValues[field.key] ?? '').trim();
          if (!rawVal) continue;
          const text = field.prefix ? `${field.prefix}${rawVal}` : rawVal;
          drawCenteredAutoFitText(
            ctx,
            text,
            field.x,
            field.y,
            field.fontSize,
            field.maxWidthPercent,
            field.fontColor || config.fontColor || '#111827',
            resolvedFamily,
            width,
            height
          );
        }

        // Draw centered QR code when verification is enabled
        if (config.verifyEnabled && verifyUrl) {
          const qrPx = Math.max(48, Math.round(((config.qrSize || 11) / 100) * width));
          const normalizedQr = qrDesign ? normalizeQrDesign(qrDesign) : null;
          let qrDataUrl: string;
          if (normalizedQr?.enabled && normalizedQr?.applyToCertificates) {
            qrDataUrl = await renderVisualQrToPngDataUrlClient({
              data: verifyUrl,
              design: { ...normalizedQr, frameStyle: 'none' },
              eventLogoUrl,
              size: qrPx,
            });
          } else {
            const { default: QRCode } = await import('qrcode');
            qrDataUrl = await QRCode.toDataURL(verifyUrl, {
              width: qrPx,
              margin: 1,
              errorCorrectionLevel: 'M',
              color: {
                dark: '#0A0B0F',
                light: '#FFFFFF',
              },
            });
          }

          const qrImg = new Image();
          await new Promise<void>((resolve, reject) => {
            qrImg.onload = () => resolve();
            qrImg.onerror = () => reject(new Error('Failed to render QR code'));
            qrImg.src = qrDataUrl;
          });

          if (cancelled) return;
          const qrCenterX = ((config.qrX ?? 86) / 100) * width;
          const qrCenterY = ((config.qrY ?? 82) / 100) * height;
          ctx.drawImage(qrImg, qrCenterX - qrPx / 2, qrCenterY - qrPx / 2, qrPx, qrPx);
        }

        if (!cancelled) {
          setReady(true);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'Unable to render certificate');
          setReady(false);
        }
      } finally {
        if (!cancelled) {
          setRendering(false);
        }
      }
    }

    draw();
    return () => {
      cancelled = true;
    };
  }, [config, participantName, fieldValues, verifyUrl, qrDesign, eventLogoUrl]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!placementMode || !onPlaceCoordinate || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const xPct = Number((((e.clientX - rect.left) / rect.width) * 100).toFixed(1));
    const yPct = Number((((e.clientY - rect.top) / rect.height) * 100).toFixed(1));
    onPlaceCoordinate(
      Math.min(100, Math.max(0, xPct)),
      Math.min(100, Math.max(0, yPct))
    );
  };

  const downloadPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !ready) return;
    setExporting('png');
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png', 1.0)
      );
      if (!blob) throw new Error('Failed to generate PNG');

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${fileBaseName}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      await onAfterDownload?.();
    } catch (err: any) {
      setError(err?.message || 'PNG download failed (check template CORS settings)');
    } finally {
      setExporting(null);
    }
  };

  const downloadPdf = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !ready) return;
    setExporting('pdf');
    try {
      const { jsPDF } = await import('jspdf');
      const imgData = canvas.toDataURL('image/png', 1.0);
      const w = canvas.width;
      const h = canvas.height;
      const orientation = w >= h ? 'landscape' : 'portrait';
      const pdf = new jsPDF({
        orientation,
        unit: 'px',
        format: [w, h],
        hotfixes: ['px_scaling'],
      });
      pdf.addImage(imgData, 'PNG', 0, 0, w, h, undefined, 'FAST');
      pdf.save(`${fileBaseName}.pdf`);
      await onAfterDownload?.();
    } catch (err: any) {
      setError(err?.message || 'PDF export failed');
    } finally {
      setExporting(null);
    }
  };

  if (!config.templateUrl) {
    return (
      <div className="border border-rule bg-[#12141C] p-10 text-center font-mono text-xs text-muted">
        No certificate template image uploaded yet. Upload a PNG, JPG, or WebP template to preview.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative border border-rule bg-[#12141C] p-2">
        {rendering && (
          <div className="absolute top-4 right-4 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#0A0B0F] border border-rule font-mono text-[11px] text-offwhite">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-signal" />
            Rendering...
          </div>
        )}
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className={`w-full h-auto block ${placementMode ? 'cursor-crosshair' : ''}`}
        />
      </div>

      {error && (
        <div className="p-3 border border-red-500/40 bg-red-500/10 font-mono text-xs text-red-300">
          {error}
        </div>
      )}

      {showDownloads && (
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={downloadPng}
              disabled={!ready || exporting !== null}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-5 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-wider hover:opacity-90 disabled:opacity-50"
            >
              {exporting === 'png' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              Download PNG
            </button>
            <button
              type="button"
              onClick={downloadPdf}
              disabled={!ready || exporting !== null}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-5 border border-ink text-ink font-mono text-xs font-bold uppercase tracking-wider hover:bg-white/5 disabled:opacity-50"
            >
              {exporting === 'pdf' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
              Download PDF
            </button>
          </div>
          <p className="font-mono text-[11px] text-muted">
            Opening from WhatsApp or Gmail in-app browser? Open this page in Chrome or Safari if downloads do not start automatically.
          </p>
        </div>
      )}
    </div>
  );
}
