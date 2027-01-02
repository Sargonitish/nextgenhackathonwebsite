'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  QrCode,
  Download,
  AlertTriangle,
  CheckCircle2,
  Mail,
  Globe,
  Sparkles,
  RotateCcw,
  Image as ImageIcon,
  ScanLine,
  Trash2,
  Move,
  Loader2,
} from 'lucide-react';
import type {
  QrCenterMode,
  QrDesignConfig,
  QrDotStyle,
  QrEyeStyle,
  QrFrameStyle,
  QrPresentationMode,
  QrSubjectArea,
} from '@/db/schema';
import {
  buildVisualQrSvg,
  DEFAULT_QR_DESIGN,
  getQrContrastRatio,
  prepareArtworkDataUriClient,
  QR_DESIGN_PRESETS,
  renderVisualQrToPngDataUrlClient,
} from '@/lib/visualQr';
import ImageUpload from './ImageUpload';

interface QrDesignStudioCardProps {
  value: QrDesignConfig;
  onChange: (next: QrDesignConfig) => void;
  eventLogoUrl?: string;
  eventName?: string;
  teamIdPrefix?: string;
  eventSlug?: string;
}

const DOT_OPTIONS: Array<{ id: QrDotStyle; label: string }> = [
  { id: 'square', label: 'Square' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'dots', label: 'Dots' },
  { id: 'classy', label: 'Classy' },
  { id: 'diamond', label: 'Diamond' },
];

const EYE_OPTIONS: Array<{ id: QrEyeStyle; label: string }> = [
  { id: 'square', label: 'Square' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'circle', label: 'Circle' },
];

const CENTER_OPTIONS: Array<{ id: QrCenterMode; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'monogram', label: 'Monogram' },
  { id: 'event_logo', label: 'Event Logo' },
  { id: 'custom_logo', label: 'Custom Logo' },
];

const FRAME_OPTIONS: Array<{ id: QrFrameStyle; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'card', label: 'Clean Card' },
  { id: 'badge_bottom', label: 'Bottom Caption' },
];

const SUBJECT_OPTIONS: Array<{ id: QrSubjectArea; label: string }> = [
  { id: 'ellipse', label: 'Ellipse' },
  { id: 'rectangle', label: 'Rectangle' },
  { id: 'off', label: 'Off' },
];

const EXPORT_SCALES = [1, 2, 4, 6, 8] as const;

type ScanCheckState = 'idle' | 'checking' | 'verified' | 'warning' | 'unsupported';

function SliderControl({
  label,
  valueText,
  min,
  max,
  step = 1,
  value,
  disabled,
  onChange,
}: {
  label: string;
  valueText: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  disabled?: boolean;
  onChange: (next: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between font-mono text-[11px]">
        <span className="text-neutral-400">{label}</span>
        <span className="text-white font-semibold tabular-nums">{valueText}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-primary cursor-pointer disabled:opacity-40"
      />
    </div>
  );
}

export default function QrDesignStudioCard({
  value,
  onChange,
  eventLogoUrl = '',
  eventName = 'HACKX 2026',
  teamIdPrefix = 'HACKX',
  eventSlug = 'hackx',
}: QrDesignStudioCardProps) {
  const [previewMode, setPreviewMode] = useState<'website' | 'email'>('website');
  const [exportScale, setExportScale] = useState<(typeof EXPORT_SCALES)[number]>(2);
  const [showOutline, setShowOutline] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [preparedArtworkUri, setPreparedArtworkUri] = useState<string | null>(null);
  const [artworkLoading, setArtworkLoading] = useState(false);
  const [scanCheck, setScanCheck] = useState<ScanCheckState>('idle');
  const [draggingSubject, setDraggingSubject] = useState(false);
  const previewContainerRef = useRef<HTMLDivElement>(null);

  const samplePayload = useMemo(() => {
    const prefix = (teamIdPrefix || 'HACKX').toUpperCase();
    return `https://marvelzhack.vercel.app/checkin?team=${prefix}-0001&token=demo_preview_token`;
  }, [teamIdPrefix]);

  const hasBackgroundArtwork = Boolean(value.backgroundImageUrl?.trim());
  const presentationMode: QrPresentationMode = value.presentationMode || 'card';

  const contrastRatio = useMemo(
    () => getQrContrastRatio(value.fgColor, value.bgColor),
    [value.fgColor, value.bgColor]
  );
  const isLowContrast = value.enabled && contrastRatio < 4.5;

  const activeLogoPreviewUrl =
    value.centerMode === 'custom_logo'
      ? value.customLogoUrl || ''
      : value.centerMode === 'event_logo'
        ? eventLogoUrl || ''
        : '';

  // Transform custom background artwork on offscreen canvas when URL or image sliders change
  useEffect(() => {
    let cancelled = false;
    const url = (value.backgroundImageUrl || '').trim();
    if (!url || !value.enabled) {
      setPreparedArtworkUri(null);
      setArtworkLoading(false);
      return;
    }

    setArtworkLoading(true);
    const artworkConfig: QrDesignConfig = {
      ...DEFAULT_QR_DESIGN,
      enabled: value.enabled,
      backgroundImageUrl: url,
      imageZoom: value.imageZoom,
      imagePosX: value.imagePosX,
      imagePosY: value.imagePosY,
      imageBrightness: value.imageBrightness,
      imageContrast: value.imageContrast,
      imageSaturation: value.imageSaturation,
      bgColor: value.bgColor,
    };
    const timer = window.setTimeout(async () => {
      const uri = await prepareArtworkDataUriClient(url, artworkConfig, 420);
      if (!cancelled) {
        setPreparedArtworkUri(uri);
        setArtworkLoading(false);
      }
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    value.enabled,
    value.backgroundImageUrl,
    value.imageZoom,
    value.imagePosX,
    value.imagePosY,
    value.imageBrightness,
    value.imageContrast,
    value.imageSaturation,
    value.bgColor,
  ]);

  const previewSvg = useMemo(
    () =>
      buildVisualQrSvg({
        data: samplePayload,
        design: value,
        logoDataUri: activeLogoPreviewUrl || null,
        backgroundImageDataUri: preparedArtworkUri,
        showSubjectOutline: Boolean(preparedArtworkUri && showOutline),
        size: previewMode === 'email' ? 230 : 270,
      }),
    [samplePayload, value, activeLogoPreviewUrl, preparedArtworkUri, showOutline, previewMode]
  );

  // Real-time browser QR decode verification (BarcodeDetector -> Html5Qrcode fallback)
  useEffect(() => {
    if (!value.enabled) {
      setScanCheck('verified');
      return;
    }
    let cancelled = false;
    setScanCheck('checking');

    const timer = window.setTimeout(async () => {
      try {
        const pngDataUrl = await renderVisualQrToPngDataUrlClient({
          data: samplePayload,
          design: value,
          eventLogoUrl,
          size: 320,
          scale: 2,
        });
        if (cancelled) return;

        // Try native BarcodeDetector first (Chrome/Edge/Android)
        const DetectorCtor = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (img: ImageBitmap) => Promise<Array<{ rawValue?: string }>> } }).BarcodeDetector;
        const res = await fetch(pngDataUrl);
        const blob = await res.blob();

        if (DetectorCtor && typeof createImageBitmap === 'function') {
          try {
            const bitmap = await createImageBitmap(blob);
            const detector = new DetectorCtor({ formats: ['qr_code'] });
            const codes = await detector.detect(bitmap);
            bitmap.close?.();
            if (!cancelled) {
              const matched = codes.some((c) => c.rawValue === samplePayload);
              setScanCheck(matched ? 'verified' : 'warning');
              return;
            }
          } catch {
            // Fall through to html5-qrcode decoder
          }
        }

        // Fallback: html5-qrcode file decoder (already bundled in project)
        let scanner: InstanceType<typeof import('html5-qrcode').Html5Qrcode> | null = null;
        try {
          const { Html5Qrcode } = await import('html5-qrcode');
          const tempId = 'vqr-hidden-scanner-node';
          let el = document.getElementById(tempId);
          if (!el) {
            el = document.createElement('div');
            el.id = tempId;
            el.style.display = 'none';
            document.body.appendChild(el);
          }
          scanner = new Html5Qrcode(tempId);
          const file = new File([blob], 'qr-check.png', { type: 'image/png' });
          const decoded = await scanner.scanFile(file, false);
          if (!cancelled) {
            setScanCheck(decoded === samplePayload ? 'verified' : 'warning');
          }
        } catch {
          if (!cancelled) {
            setScanCheck('warning');
          }
        } finally {
          try {
            scanner?.clear();
          } catch {}
        }
      } catch {
        if (!cancelled) {
          setScanCheck('unsupported');
        }
      }
    }, 550);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [samplePayload, value, eventLogoUrl, preparedArtworkUri]);

  const updateField = <K extends keyof QrDesignConfig>(key: K, val: QrDesignConfig[K]) => {
    onChange({
      ...value,
      preset: key === 'preset' ? (val as QrDesignConfig['preset']) : 'custom',
      [key]: val,
    });
  };

  const applyPreset = (presetConfig: QrDesignConfig) => {
    onChange({
      ...presetConfig,
      customLogoUrl: value.customLogoUrl || '',
      backgroundImageUrl: value.backgroundImageUrl || '',
      applyToCertificates: value.applyToCertificates,
      applyToTableTents: value.applyToTableTents,
    });
  };

  const updateSubjectFromPointer = (clientX: number, clientY: number) => {
    const el = previewContainerRef.current;
    if (!el || !preparedArtworkUri || (value.subjectArea ?? 'ellipse') === 'off') return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    const posX = Math.round(Math.min(50, Math.max(-50, (nx - 0.5) * 100)));
    const posY = Math.round(Math.min(50, Math.max(-50, (ny - 0.5) * 100)));
    onChange({
      ...value,
      preset: 'custom',
      subjectPosX: posX,
      subjectPosY: posY,
    });
  };

  const handleDownloadPng = async () => {
    setDownloading(true);
    try {
      const pngUrl = await renderVisualQrToPngDataUrlClient({
        data: samplePayload,
        design: value,
        eventLogoUrl,
        size: 320,
        scale: exportScale,
      });
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = `${(teamIdPrefix || 'hackx').toLowerCase()}-visual-qr-${exportScale}x.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="p-5 sm:p-6 rounded-xl border border-white/10 bg-[#12121c] space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <h2 className="font-mono text-sm font-bold text-white flex items-center gap-2">
            <QrCode className="w-4 h-4 text-primary" />
            Visual QR Studio (Website & Email)
          </h2>
          <p className="text-xs text-neutral-400 font-mono mt-1">
            Turn any custom image into a scannable Visual QR code, or craft a branded studio QR for tickets and confirmation emails.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_QR_DESIGN })}
            className="min-h-[36px] px-3 rounded-lg border border-white/15 bg-black/40 text-neutral-300 hover:text-white font-mono text-[11px] inline-flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>

          <button
            type="button"
            onClick={() => updateField('enabled', !value.enabled)}
            className={`min-h-[36px] px-3.5 rounded-lg border font-mono text-[11px] font-bold inline-flex items-center gap-2 transition-colors ${
              value.enabled
                ? 'border-primary/40 bg-primary/15 text-primary'
                : 'border-white/15 bg-black/40 text-neutral-400'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${value.enabled ? 'bg-primary' : 'bg-neutral-500'}`}
            />
            {value.enabled ? 'Custom Design ON' : 'Classic QR Only'}
          </button>
        </div>
      </div>

      {/* Quick Presets */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-neutral-400">
          <Sparkles className="w-3.5 h-3.5 text-primary" />
          01 / Quick Presets
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {QR_DESIGN_PRESETS.map((preset) => {
            const active = value.enabled && value.preset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.config)}
                className={`p-3 rounded-xl border text-left transition-all ${
                  active
                    ? 'border-primary bg-primary/10 text-white'
                    : 'border-white/10 bg-black/30 text-neutral-300 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold">{preset.name}</span>
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/20"
                      style={{ backgroundColor: preset.config.bgColor }}
                    />
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/20"
                      style={{ backgroundColor: preset.config.fgColor }}
                    />
                  </span>
                </div>
                <p className="font-mono text-[10px] text-neutral-400 mt-1 line-clamp-2">
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split: Controls Left, Sticky Live Preview Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* 02 IMAGE (Full-Canvas Custom Artwork) */}
          <div className="p-4 rounded-xl border border-white/10 bg-black/30 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-xs font-bold text-white">
                <ImageIcon className="w-4 h-4 text-primary" />
                02 / Custom Image (Visual QR Artwork)
              </div>
              {hasBackgroundArtwork && (
                <button
                  type="button"
                  onClick={() => updateField('backgroundImageUrl', '')}
                  className="px-2.5 py-1 rounded-lg border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 font-mono text-[10px] inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear Image
                </button>
              )}
            </div>

            <p className="font-mono text-[11px] text-neutral-400">
              Upload any custom photo, mascot, poster, or artwork (or paste an HTTPS image URL). It will blend across the entire QR code on both the website ticket and confirmation emails.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <ImageUpload
                label="Upload Custom QR Image"
                value={value.backgroundImageUrl || ''}
                onChange={(url) => updateField('backgroundImageUrl', url)}
                eventSlug={eventSlug}
                aspect="auto"
              />
              <div className="space-y-2">
                <label className="block text-xs font-mono text-neutral-400">
                  Or Paste Direct HTTPS Image URL
                </label>
                <input
                  type="url"
                  disabled={!value.enabled}
                  value={value.backgroundImageUrl || ''}
                  onChange={(e) => updateField('backgroundImageUrl', e.target.value)}
                  placeholder="https://res.cloudinary.com/..."
                  className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-white font-mono text-xs focus:outline-none focus:border-primary disabled:opacity-40"
                />
                <p className="font-mono text-[10px] text-neutral-500">
                  Works best with a clear central subject and good contrast.
                </p>
              </div>
            </div>

            {hasBackgroundArtwork && (
              <div className="pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <SliderControl
                  label="Zoom"
                  valueText={`${(value.imageZoom ?? 1).toFixed(2)}x`}
                  min={0.5}
                  max={2.5}
                  step={0.05}
                  value={value.imageZoom ?? 1}
                  disabled={!value.enabled}
                  onChange={(v) => updateField('imageZoom', v)}
                />
                <SliderControl
                  label="Opacity"
                  valueText={`${Math.round((value.imageOpacity ?? 1) * 100)}%`}
                  min={0.2}
                  max={1}
                  step={0.05}
                  value={value.imageOpacity ?? 1}
                  disabled={!value.enabled}
                  onChange={(v) => updateField('imageOpacity', v)}
                />
                <SliderControl
                  label="Position X"
                  valueText={`${value.imagePosX ?? 0}%`}
                  min={-50}
                  max={50}
                  step={1}
                  value={value.imagePosX ?? 0}
                  disabled={!value.enabled}
                  onChange={(v) => updateField('imagePosX', v)}
                />
                <SliderControl
                  label="Position Y"
                  valueText={`${value.imagePosY ?? 0}%`}
                  min={-50}
                  max={50}
                  step={1}
                  value={value.imagePosY ?? 0}
                  disabled={!value.enabled}
                  onChange={(v) => updateField('imagePosY', v)}
                />
                <SliderControl
                  label="Brightness"
                  valueText={`${(value.imageBrightness ?? 1).toFixed(2)}x`}
                  min={0.5}
                  max={1.5}
                  step={0.05}
                  value={value.imageBrightness ?? 1}
                  disabled={!value.enabled}
                  onChange={(v) => updateField('imageBrightness', v)}
                />
                <SliderControl
                  label="Contrast"
                  valueText={`${(value.imageContrast ?? 1).toFixed(2)}x`}
                  min={0.5}
                  max={1.5}
                  step={0.05}
                  value={value.imageContrast ?? 1}
                  disabled={!value.enabled}
                  onChange={(v) => updateField('imageContrast', v)}
                />
                <SliderControl
                  label="Saturation"
                  valueText={`${(value.imageSaturation ?? 1).toFixed(2)}x`}
                  min={0}
                  max={2}
                  step={0.05}
                  value={value.imageSaturation ?? 1}
                  disabled={!value.enabled}
                  onChange={(v) => updateField('imageSaturation', v)}
                />
              </div>
            )}
          </div>

          {/* 03 SUBJECT MASKING (Visual QR Subject Controls) */}
          {hasBackgroundArtwork && (
            <div className="p-4 rounded-xl border border-white/10 bg-black/30 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-mono text-xs font-bold text-white">
                  <Move className="w-4 h-4 text-primary" />
                  03 / Subject Mask & Scan Protection
                </div>
                <label className="inline-flex items-center gap-2 font-mono text-[11px] text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showOutline}
                    onChange={(e) => setShowOutline(e.target.checked)}
                    className="accent-primary"
                  />
                  <span>Show outline (preview only)</span>
                </label>
              </div>

              <p className="font-mono text-[11px] text-neutral-400">
                Mark the part of your image that matters most. Dots get lighter there so the subject stays clear. Drag directly on the preview to move it.
              </p>

              {/* Subject Area Pills */}
              <div className="flex flex-wrap gap-2">
                {SUBJECT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!value.enabled}
                    onClick={() => updateField('subjectArea', opt.id)}
                    className={`min-h-[34px] px-3 rounded-lg border font-mono text-xs transition-colors disabled:opacity-40 ${
                      (value.subjectArea ?? 'ellipse') === opt.id
                        ? 'border-primary bg-primary text-black font-bold'
                        : 'border-white/15 bg-black/40 text-neutral-300 hover:border-white/30'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {(value.subjectArea ?? 'ellipse') !== 'off' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <SliderControl
                    label="Horizontal"
                    valueText={`${value.subjectPosX ?? 0}%`}
                    min={-50}
                    max={50}
                    value={value.subjectPosX ?? 0}
                    disabled={!value.enabled}
                    onChange={(v) => updateField('subjectPosX', v)}
                  />
                  <SliderControl
                    label="Vertical"
                    valueText={`${value.subjectPosY ?? 8}%`}
                    min={-50}
                    max={50}
                    value={value.subjectPosY ?? 8}
                    disabled={!value.enabled}
                    onChange={(v) => updateField('subjectPosY', v)}
                  />
                  <SliderControl
                    label="Width"
                    valueText={`${value.subjectWidth ?? 58}%`}
                    min={15}
                    max={95}
                    value={value.subjectWidth ?? 58}
                    disabled={!value.enabled}
                    onChange={(v) => updateField('subjectWidth', v)}
                  />
                  <SliderControl
                    label="Height"
                    valueText={`${value.subjectHeight ?? 80}%`}
                    min={15}
                    max={95}
                    value={value.subjectHeight ?? 80}
                    disabled={!value.enabled}
                    onChange={(v) => updateField('subjectHeight', v)}
                  />
                  <SliderControl
                    label="Soft Edge"
                    valueText={`${value.subjectSoftEdge ?? 35}%`}
                    min={0}
                    max={100}
                    value={value.subjectSoftEdge ?? 35}
                    disabled={!value.enabled}
                    onChange={(v) => updateField('subjectSoftEdge', v)}
                  />
                </div>
              )}

              <div className="pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <SliderControl
                  label="Dots on Subject"
                  valueText={`${value.dotsOnSubject ?? 40}%`}
                  min={10}
                  max={100}
                  value={value.dotsOnSubject ?? 40}
                  disabled={!value.enabled}
                  onChange={(v) => updateField('dotsOnSubject', v)}
                />
                <SliderControl
                  label="Dots on Background"
                  valueText={`${value.dotsOnBackground ?? 100}%`}
                  min={30}
                  max={100}
                  value={value.dotsOnBackground ?? 100}
                  disabled={!value.enabled}
                  onChange={(v) => updateField('dotsOnBackground', v)}
                />
                <SliderControl
                  label="Scan Protection"
                  valueText={`${value.scanProtection ?? 50}%`}
                  min={0}
                  max={100}
                  value={value.scanProtection ?? 50}
                  disabled={!value.enabled}
                  onChange={(v) => updateField('scanProtection', v)}
                />
              </div>
            </div>
          )}

          {/* Module, Eye & Color Styling */}
          <div className="space-y-5">
            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-2">
                Module Dot Style
              </label>
              <div className="flex flex-wrap gap-2">
                {DOT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!value.enabled}
                    onClick={() => updateField('dotStyle', opt.id)}
                    className={`min-h-[36px] px-3 rounded-lg border font-mono text-xs transition-colors disabled:opacity-40 ${
                      value.dotStyle === opt.id && value.enabled
                        ? 'border-primary bg-primary text-black font-bold'
                        : 'border-white/15 bg-black/40 text-neutral-300 hover:border-white/30'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-2">
                Corner Finder Eye Style
              </label>
              <div className="flex flex-wrap gap-2">
                {EYE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!value.enabled}
                    onClick={() => updateField('eyeStyle', opt.id)}
                    className={`min-h-[36px] px-3 rounded-lg border font-mono text-xs transition-colors disabled:opacity-40 ${
                      value.eyeStyle === opt.id && value.enabled
                        ? 'border-primary bg-primary text-black font-bold'
                        : 'border-white/15 bg-black/40 text-neutral-300 hover:border-white/30'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Colors & Gradient */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-mono text-neutral-400 mb-1">
                  Foreground
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    disabled={!value.enabled}
                    value={value.fgColor}
                    onChange={(e) => updateField('fgColor', e.target.value.toUpperCase())}
                    className="w-8 h-8 rounded cursor-pointer bg-transparent border border-white/20 disabled:opacity-40"
                  />
                  <input
                    type="text"
                    disabled={!value.enabled}
                    value={value.fgColor}
                    onChange={(e) => updateField('fgColor', e.target.value.toUpperCase())}
                    className="w-full px-2 py-1.5 rounded bg-black/40 border border-white/15 text-[11px] font-mono text-white disabled:opacity-40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono text-neutral-400 mb-1">
                  Background
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    disabled={!value.enabled}
                    value={value.bgColor}
                    onChange={(e) => updateField('bgColor', e.target.value.toUpperCase())}
                    className="w-8 h-8 rounded cursor-pointer bg-transparent border border-white/20 disabled:opacity-40"
                  />
                  <input
                    type="text"
                    disabled={!value.enabled}
                    value={value.bgColor}
                    onChange={(e) => updateField('bgColor', e.target.value.toUpperCase())}
                    className="w-full px-2 py-1.5 rounded bg-black/40 border border-white/15 text-[11px] font-mono text-white disabled:opacity-40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono text-neutral-400 mb-1">
                  Corner Eyes
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    disabled={!value.enabled}
                    value={value.eyeColor || value.fgColor}
                    onChange={(e) => updateField('eyeColor', e.target.value.toUpperCase())}
                    className="w-8 h-8 rounded cursor-pointer bg-transparent border border-white/20 disabled:opacity-40"
                  />
                  <input
                    type="text"
                    disabled={!value.enabled}
                    value={value.eyeColor || value.fgColor}
                    onChange={(e) => updateField('eyeColor', e.target.value.toUpperCase())}
                    className="w-full px-2 py-1.5 rounded bg-black/40 border border-white/15 text-[11px] font-mono text-white disabled:opacity-40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono text-neutral-400 mb-1 flex items-center justify-between">
                  <span>Gradient</span>
                  <input
                    type="checkbox"
                    disabled={!value.enabled}
                    checked={value.useGradient}
                    onChange={(e) => updateField('useGradient', e.target.checked)}
                    className="accent-primary"
                  />
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    disabled={!value.enabled || !value.useGradient}
                    value={value.fgAccentColor || '#EA580C'}
                    onChange={(e) => updateField('fgAccentColor', e.target.value.toUpperCase())}
                    className="w-8 h-8 rounded cursor-pointer bg-transparent border border-white/20 disabled:opacity-40"
                  />
                  <input
                    type="text"
                    disabled={!value.enabled || !value.useGradient}
                    value={value.fgAccentColor || '#EA580C'}
                    onChange={(e) => updateField('fgAccentColor', e.target.value.toUpperCase())}
                    className="w-full px-2 py-1.5 rounded bg-black/40 border border-white/15 text-[11px] font-mono text-white disabled:opacity-40"
                  />
                </div>
              </div>
            </div>

            {/* Center Emblem (shown when not in full-canvas artwork mode) */}
            {!hasBackgroundArtwork && (
              <div className="space-y-3">
                <label className="block text-xs font-mono text-neutral-400">
                  Center Emblem (Standard QR Mode)
                </label>
                <div className="flex flex-wrap gap-2">
                  {CENTER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!value.enabled}
                      onClick={() => updateField('centerMode', opt.id)}
                      className={`min-h-[36px] px-3 rounded-lg border font-mono text-xs transition-colors disabled:opacity-40 ${
                        value.centerMode === opt.id && value.enabled
                          ? 'border-primary bg-primary text-black font-bold'
                          : 'border-white/15 bg-black/40 text-neutral-300 hover:border-white/30'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {value.enabled && value.centerMode === 'monogram' && (
                  <div className="max-w-xs">
                    <label className="block text-[11px] font-mono text-neutral-400 mb-1">
                      Monogram Text (up to 4 characters)
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      value={value.monogramText || ''}
                      onChange={(e) => updateField('monogramText', e.target.value.toUpperCase())}
                      placeholder="HX"
                      className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white font-mono text-xs uppercase focus:outline-none focus:border-primary"
                    />
                  </div>
                )}

                {value.enabled && value.centerMode === 'event_logo' && !eventLogoUrl && (
                  <p className="font-mono text-[11px] text-amber-300">
                    Upload a Header Navbar Logo above to embed it in the QR center.
                  </p>
                )}

                {value.enabled && value.centerMode === 'custom_logo' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                    <ImageUpload
                      label="Custom Center Logo"
                      value={value.customLogoUrl || ''}
                      onChange={(url) => updateField('customLogoUrl', url)}
                      eventSlug={eventSlug}
                      aspect="square"
                    />
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-mono text-neutral-400">
                        Or Paste Logo HTTPS URL
                      </label>
                      <input
                        type="url"
                        value={value.customLogoUrl || ''}
                        onChange={(e) => updateField('customLogoUrl', e.target.value)}
                        placeholder="https://..."
                        className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white font-mono text-xs focus:outline-none focus:border-primary"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Frame & Desk Caption (Card Mode) */}
            {presentationMode === 'card' && (
              <div className="space-y-3">
                <label className="block text-xs font-mono text-neutral-400">
                  Card Frame & Desk Caption
                </label>
                <div className="flex flex-wrap gap-2">
                  {FRAME_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!value.enabled}
                      onClick={() => updateField('frameStyle', opt.id)}
                      className={`min-h-[36px] px-3 rounded-lg border font-mono text-xs transition-colors disabled:opacity-40 ${
                        value.frameStyle === opt.id && value.enabled
                          ? 'border-primary bg-primary text-black font-bold'
                          : 'border-white/15 bg-black/40 text-neutral-300 hover:border-white/30'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {value.enabled && value.frameStyle === 'badge_bottom' && (
                  <div className="max-w-xs">
                    <label className="block text-[11px] font-mono text-neutral-400 mb-1">
                      Bottom Caption Label (max 24 chars)
                    </label>
                    <input
                      type="text"
                      maxLength={24}
                      value={value.frameLabel || ''}
                      onChange={(e) => updateField('frameLabel', e.target.value.toUpperCase())}
                      placeholder="SCAN AT DESK"
                      className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white font-mono text-xs uppercase focus:outline-none focus:border-primary"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Extra Surfaces */}
            <div className="pt-2 border-t border-white/10 flex flex-wrap gap-4 font-mono text-xs text-neutral-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!value.enabled}
                  checked={value.applyToTableTents}
                  onChange={(e) => updateField('applyToTableTents', e.target.checked)}
                  className="accent-primary"
                />
                <span>Apply to printable Table Tents PDF</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!value.enabled}
                  checked={value.applyToCertificates}
                  onChange={(e) => updateField('applyToCertificates', e.target.checked)}
                  className="accent-primary"
                />
                <span>Apply to Certificate verification QR</span>
              </label>
            </div>
          </div>
        </div>

        {/* Sticky Live Preview Column */}
        <div className="lg:col-span-5 lg:sticky lg:top-6 rounded-xl border border-white/10 bg-black/50 p-5 space-y-4">
          {/* Top Switchers: Ticket/Email + Card/Stamp */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-white/10 bg-black/60 p-0.5">
              <button
                type="button"
                onClick={() => setPreviewMode('website')}
                className={`px-2.5 py-1.5 rounded-md font-mono text-[11px] inline-flex items-center gap-1.5 transition-colors ${
                  previewMode === 'website'
                    ? 'bg-primary text-black font-bold'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                Ticket
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('email')}
                className={`px-2.5 py-1.5 rounded-md font-mono text-[11px] inline-flex items-center gap-1.5 transition-colors ${
                  previewMode === 'email'
                    ? 'bg-primary text-black font-bold'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                Email
              </button>
            </div>

            <div className="inline-flex rounded-lg border border-white/10 bg-black/60 p-0.5">
              <button
                type="button"
                disabled={!value.enabled}
                onClick={() => updateField('presentationMode', 'card')}
                className={`px-2.5 py-1.5 rounded-md font-mono text-[11px] transition-colors disabled:opacity-40 ${
                  presentationMode === 'card'
                    ? 'bg-white text-black font-bold'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                Card
              </button>
              <button
                type="button"
                disabled={!value.enabled}
                onClick={() => updateField('presentationMode', 'stamp')}
                className={`px-2.5 py-1.5 rounded-md font-mono text-[11px] transition-colors disabled:opacity-40 ${
                  presentationMode === 'stamp'
                    ? 'bg-white text-black font-bold'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                Stamp
              </button>
            </div>
          </div>

          {/* Interactive Draggable Preview Box */}
          {previewMode === 'website' ? (
            <div className="rounded-xl border border-white/10 bg-[#0A0B0F] p-5 flex flex-col items-center text-center space-y-3">
              <span className="font-mono text-[10px] uppercase tracking-widest text-neutral-400">
                {eventName} Official Entry Pass
              </span>
              <div
                ref={previewContainerRef}
                onPointerDown={(e) => {
                  if (!preparedArtworkUri || (value.subjectArea ?? 'ellipse') === 'off') return;
                  setDraggingSubject(true);
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  updateSubjectFromPointer(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (!draggingSubject) return;
                  updateSubjectFromPointer(e.clientX, e.clientY);
                }}
                onPointerUp={() => setDraggingSubject(false)}
                onPointerCancel={() => setDraggingSubject(false)}
                className={`relative inline-block shadow-2xl select-none ${
                  preparedArtworkUri && (value.subjectArea ?? 'ellipse') !== 'off'
                    ? 'cursor-move touch-none'
                    : ''
                }`}
                title={
                  preparedArtworkUri
                    ? 'Drag to reposition the subject mask'
                    : 'Live Visual QR Preview'
                }
              >
                {artworkLoading && (
                  <div className="absolute inset-0 z-10 bg-black/50 flex items-center justify-center rounded-lg">
                    <Loader2 className="w-5 h-5 animate-spin text-primary" />
                  </div>
                )}
                <div dangerouslySetInnerHTML={{ __html: previewSvg }} />
              </div>
              <span className="font-mono text-xs font-bold text-white">
                {(teamIdPrefix || 'HACKX').toUpperCase()}-0001
              </span>
            </div>
          ) : (
            <div className="rounded-xl border border-neutral-200 bg-[#F4F6FA] p-4 flex flex-col items-center text-center space-y-2.5">
              <div className="w-full rounded-lg bg-[#0A0B0F] px-3 py-2 text-left">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#E6F000]">
                  {eventName}
                </span>
                <div className="font-sans text-xs font-semibold text-white">
                  Registration Confirmed: {(teamIdPrefix || 'HACKX').toUpperCase()}-0001
                </div>
              </div>
              <div
                ref={previewContainerRef}
                className="relative inline-block"
                dangerouslySetInnerHTML={{ __html: previewSvg }}
              />
              <p className="font-mono text-[10px] text-neutral-600">
                Attached as crisp server-rendered PNG (cid:ticket-qr) for Gmail, Outlook, and Apple Mail.
              </p>
            </div>
          )}

          {/* Export Scale (1x..8x) & Download PNG */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="inline-flex items-center gap-1">
              {EXPORT_SCALES.map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setExportScale(sc)}
                  className={`px-2 py-1 rounded-md border font-mono text-[10px] transition-colors ${
                    exportScale === sc
                      ? 'border-primary bg-primary/15 text-primary font-bold'
                      : 'border-white/10 bg-black/40 text-neutral-400 hover:text-white'
                  }`}
                >
                  {sc}x
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloading}
              className="px-3 py-1.5 rounded-lg bg-white text-black hover:bg-neutral-200 font-mono text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              {downloading ? 'Exporting...' : `Download PNG (${exportScale}x)`}
            </button>
          </div>

          {/* Live Browser QR Reader Verification */}
          <div
            className={`p-3 rounded-lg border font-mono text-[11px] flex items-start gap-2.5 ${
              scanCheck === 'warning' || isLowContrast
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                : scanCheck === 'verified'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                  : 'border-white/15 bg-white/5 text-neutral-300'
            }`}
          >
            {scanCheck === 'checking' ? (
              <Loader2 className="w-4 h-4 shrink-0 mt-0.5 animate-spin text-primary" />
            ) : scanCheck === 'warning' || isLowContrast ? (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            ) : scanCheck === 'verified' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
            ) : (
              <ScanLine className="w-4 h-4 shrink-0 mt-0.5 text-neutral-400" />
            )}
            <div>
              <div className="font-bold">
                {scanCheck === 'checking'
                  ? 'Checking QR readability...'
                  : scanCheck === 'verified'
                    ? `Verified Scannable (Contrast ${contrastRatio}:1)`
                    : scanCheck === 'warning'
                      ? `Hard to scan (Contrast ${contrastRatio}:1)`
                      : `Contrast Ratio: ${contrastRatio}:1`}
              </div>
              <div className="text-[10px] opacity-80 mt-0.5">
                {scanCheck === 'warning'
                  ? 'Raise Scan Protection, increase Dots on Subject, or lower Image Opacity so phone cameras decode reliably.'
                  : isLowContrast
                    ? 'Keep foreground and background contrast at 4.5:1 or higher for dim auditorium scanning.'
                    : 'Decoded live by browser QR reader. Always test-scan on your phone before saving.'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
