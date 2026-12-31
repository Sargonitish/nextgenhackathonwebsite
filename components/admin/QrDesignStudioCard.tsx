'use client';

import { useMemo, useState } from 'react';
import {
  QrCode,
  Download,
  AlertTriangle,
  CheckCircle2,
  Mail,
  Globe,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import type {
  QrCenterMode,
  QrDesignConfig,
  QrDotStyle,
  QrEyeStyle,
  QrFrameStyle,
} from '@/db/schema';
import {
  buildVisualQrSvg,
  DEFAULT_QR_DESIGN,
  getQrContrastRatio,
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

export default function QrDesignStudioCard({
  value,
  onChange,
  eventLogoUrl = '',
  eventName = 'HACKX 2026',
  teamIdPrefix = 'HACKX',
  eventSlug = 'hackx',
}: QrDesignStudioCardProps) {
  const [previewMode, setPreviewMode] = useState<'website' | 'email'>('website');
  const [downloading, setDownloading] = useState(false);

  const samplePayload = useMemo(() => {
    const prefix = (teamIdPrefix || 'HACKX').toUpperCase();
    return `https://marvelzhack.vercel.app/checkin?team=${prefix}-0001&token=demo_preview_token`;
  }, [teamIdPrefix]);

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

  const previewSvg = useMemo(
    () =>
      buildVisualQrSvg({
        data: samplePayload,
        design: value,
        logoDataUri: activeLogoPreviewUrl || null,
        size: previewMode === 'email' ? 220 : 260,
      }),
    [samplePayload, value, activeLogoPreviewUrl, previewMode]
  );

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
      applyToCertificates: value.applyToCertificates,
      applyToTableTents: value.applyToTableTents,
    });
  };

  const handleDownloadTestPng = async () => {
    setDownloading(true);
    try {
      const pngUrl = await renderVisualQrToPngDataUrlClient({
        data: samplePayload,
        design: value,
        eventLogoUrl,
        size: 400,
      });
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = `${(teamIdPrefix || 'hackx').toLowerCase()}-sample-qr.png`;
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
            Control the exact branded QR code design participants see on their ticket and receive in confirmation emails.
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

      {/* Presets Strip */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-neutral-400">
          <Sparkles className="w-3.5 h-3.5 text-primary" />
          Quick Presets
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

      {/* Main Split: Controls Left, Live Preview Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Controls */}
        <div className="lg:col-span-7 space-y-5">
          {/* Dot Style */}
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

          {/* Eye Style */}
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

          {/* Center Badge Mode */}
          <div className="space-y-3">
            <label className="block text-xs font-mono text-neutral-400">
              Center Emblem (ECC Level H enabled automatically)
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
              <div className="max-w-sm">
                <ImageUpload
                  label="Custom Square QR Center Logo"
                  value={value.customLogoUrl || ''}
                  onChange={(url) => updateField('customLogoUrl', url)}
                  eventSlug={eventSlug}
                  aspect="square"
                />
              </div>
            )}
          </div>

          {/* Frame & Caption */}
          <div className="space-y-3">
            <label className="block text-xs font-mono text-neutral-400">
              Frame & Desk Caption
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

        {/* Live Preview Column */}
        <div className="lg:col-span-5 rounded-xl border border-white/10 bg-black/50 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-white/10 bg-black/60 p-0.5">
              <button
                type="button"
                onClick={() => setPreviewMode('website')}
                className={`px-3 py-1.5 rounded-md font-mono text-[11px] inline-flex items-center gap-1.5 transition-colors ${
                  previewMode === 'website'
                    ? 'bg-primary text-black font-bold'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                Ticket View
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('email')}
                className={`px-3 py-1.5 rounded-md font-mono text-[11px] inline-flex items-center gap-1.5 transition-colors ${
                  previewMode === 'email'
                    ? 'bg-primary text-black font-bold'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                Email View
              </button>
            </div>

            <button
              type="button"
              onClick={handleDownloadTestPng}
              disabled={downloading}
              className="px-2.5 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-neutral-200 font-mono text-[11px] inline-flex items-center gap-1.5 transition-colors disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              Test PNG
            </button>
          </div>

          {previewMode === 'website' ? (
            <div className="rounded-xl border border-white/10 bg-[#0A0B0F] p-5 flex flex-col items-center text-center space-y-3">
              <span className="font-mono text-[10px] uppercase tracking-widest text-neutral-400">
                {eventName} Official Entry Pass
              </span>
              <div
                className="inline-block shadow-2xl"
                dangerouslySetInnerHTML={{ __html: previewSvg }}
              />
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
                className="inline-block"
                dangerouslySetInnerHTML={{ __html: previewSvg }}
              />
              <p className="font-mono text-[10px] text-neutral-600">
                Attached as crisp PNG (cid:ticket-qr) for Gmail, Outlook, and Apple Mail.
              </p>
            </div>
          )}

          {/* Scannability & Contrast Meter */}
          <div
            className={`p-3 rounded-lg border font-mono text-[11px] flex items-start gap-2.5 ${
              isLowContrast
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
            }`}
          >
            {isLowContrast ? (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
            )}
            <div>
              <div className="font-bold">
                Contrast Ratio: {contrastRatio}:1 ({isLowContrast ? 'Low contrast warning' : 'Scanner-safe'})
              </div>
              <div className="text-[10px] opacity-80 mt-0.5">
                {isLowContrast
                  ? 'Keep foreground and background contrast at 4.5:1 or higher so phone cameras scan instantly in dim auditoriums.'
                  : 'High error correction (ECC H) and quiet zone enforced. Test-scan with your phone camera before saving.'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
