import QRCode from 'qrcode';
import { z } from 'zod';
import type {
  QrCenterMode,
  QrDesignConfig,
  QrDotStyle,
  QrEyeStyle,
  QrFrameStyle,
  QrPresetId,
} from '@/db/schema';

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export const qrDesignSchema = z.object({
  enabled: z.boolean().default(true),
  preset: z
    .enum(['studio_ink', 'clean_minimal', 'rounded_tech', 'signal_dark', 'custom'])
    .default('studio_ink'),
  dotStyle: z.enum(['square', 'rounded', 'dots', 'diamond', 'classy']).default('rounded'),
  eyeStyle: z.enum(['square', 'rounded', 'circle']).default('rounded'),
  fgColor: z.string().regex(HEX_COLOR_RE, 'Foreground color must be a 6-digit hex color'),
  fgAccentColor: z
    .string()
    .regex(HEX_COLOR_RE, 'Gradient accent color must be a 6-digit hex color')
    .optional()
    .or(z.literal('')),
  useGradient: z.boolean().default(false),
  bgColor: z.string().regex(HEX_COLOR_RE, 'Background color must be a 6-digit hex color'),
  eyeColor: z
    .string()
    .regex(HEX_COLOR_RE, 'Finder eye color must be a 6-digit hex color')
    .optional()
    .or(z.literal('')),
  centerMode: z.enum(['none', 'event_logo', 'custom_logo', 'monogram']).default('monogram'),
  customLogoUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (val) => !val || /^https:\/\/[^\s]+$/i.test(val),
      'Custom QR logo URL must be a valid HTTPS link'
    )
    .optional()
    .or(z.literal('')),
  monogramText: z.string().trim().max(4, 'Monogram must be 4 characters or fewer').optional(),
  frameStyle: z.enum(['none', 'card', 'badge_bottom']).default('badge_bottom'),
  frameLabel: z.string().trim().max(24, 'Frame caption must be 24 characters or fewer').optional(),
  applyToCertificates: z.boolean().default(false),
  applyToTableTents: z.boolean().default(true),
});

export const DEFAULT_QR_DESIGN: QrDesignConfig = {
  enabled: true,
  preset: 'studio_ink',
  dotStyle: 'rounded',
  eyeStyle: 'rounded',
  fgColor: '#141923',
  fgAccentColor: '#EA580C',
  useGradient: false,
  bgColor: '#F5F2E9',
  eyeColor: '#141923',
  centerMode: 'monogram',
  customLogoUrl: '',
  monogramText: 'HX',
  frameStyle: 'badge_bottom',
  frameLabel: 'SCAN AT DESK',
  applyToCertificates: false,
  applyToTableTents: true,
};

export interface QrDesignPreset {
  id: Exclude<QrPresetId, 'custom'>;
  name: string;
  description: string;
  config: QrDesignConfig;
}

export const QR_DESIGN_PRESETS: QrDesignPreset[] = [
  {
    id: 'studio_ink',
    name: 'Studio Ink',
    description: 'Warm parchment card, rounded dark ink modules, crisp desk caption',
    config: { ...DEFAULT_QR_DESIGN },
  },
  {
    id: 'clean_minimal',
    name: 'Clean Minimal',
    description: 'Pure white background, soft dots, circular finder eyes',
    config: {
      enabled: true,
      preset: 'clean_minimal',
      dotStyle: 'dots',
      eyeStyle: 'circle',
      fgColor: '#0F172A',
      fgAccentColor: '#2563EB',
      useGradient: false,
      bgColor: '#FFFFFF',
      eyeColor: '#0F172A',
      centerMode: 'event_logo',
      customLogoUrl: '',
      monogramText: 'HX',
      frameStyle: 'card',
      frameLabel: 'OFFICIAL PASS',
      applyToCertificates: false,
      applyToTableTents: true,
    },
  },
  {
    id: 'rounded_tech',
    name: 'Rounded Tech',
    description: 'Subtle ink-to-orange gradient with classy diagonal modules',
    config: {
      enabled: true,
      preset: 'rounded_tech',
      dotStyle: 'classy',
      eyeStyle: 'rounded',
      fgColor: '#111827',
      fgAccentColor: '#C2410C',
      useGradient: true,
      bgColor: '#FFFFFF',
      eyeColor: '#111827',
      centerMode: 'monogram',
      customLogoUrl: '',
      monogramText: 'HX',
      frameStyle: 'badge_bottom',
      frameLabel: 'VERIFY ENTRY',
      applyToCertificates: false,
      applyToTableTents: true,
    },
  },
  {
    id: 'signal_dark',
    name: 'Signal Dark',
    description: 'Architectural dark obsidian card with high-contrast ivory modules',
    config: {
      enabled: true,
      preset: 'signal_dark',
      dotStyle: 'diamond',
      eyeStyle: 'square',
      fgColor: '#F5F2E9',
      fgAccentColor: '#E6F000',
      useGradient: true,
      bgColor: '#0A0B0F',
      eyeColor: '#E6F000',
      centerMode: 'monogram',
      customLogoUrl: '',
      monogramText: 'HX',
      frameStyle: 'badge_bottom',
      frameLabel: 'HACKX PASS',
      applyToCertificates: false,
      applyToTableTents: true,
    },
  },
];

function safeHex(val: unknown, fallback: string): string {
  return typeof val === 'string' && HEX_COLOR_RE.test(val.trim()) ? val.trim().toUpperCase() : fallback;
}

export function normalizeQrDesign(raw?: Partial<QrDesignConfig> | null): QrDesignConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_QR_DESIGN };
  }
  const dotStyles: QrDotStyle[] = ['square', 'rounded', 'dots', 'diamond', 'classy'];
  const eyeStyles: QrEyeStyle[] = ['square', 'rounded', 'circle'];
  const centerModes: QrCenterMode[] = ['none', 'event_logo', 'custom_logo', 'monogram'];
  const frameStyles: QrFrameStyle[] = ['none', 'card', 'badge_bottom'];
  const presets: QrPresetId[] = [
    'studio_ink',
    'clean_minimal',
    'rounded_tech',
    'signal_dark',
    'custom',
  ];

  const fgColor = safeHex(raw.fgColor, DEFAULT_QR_DESIGN.fgColor);
  const bgColor = safeHex(raw.bgColor, DEFAULT_QR_DESIGN.bgColor);
  const fgAccentColor = safeHex(raw.fgAccentColor, DEFAULT_QR_DESIGN.fgAccentColor || '#EA580C');
  const eyeColor = raw.eyeColor ? safeHex(raw.eyeColor, fgColor) : fgColor;

  return {
    enabled: raw.enabled !== false,
    preset: presets.includes(raw.preset as QrPresetId) ? (raw.preset as QrPresetId) : 'studio_ink',
    dotStyle: dotStyles.includes(raw.dotStyle as QrDotStyle)
      ? (raw.dotStyle as QrDotStyle)
      : DEFAULT_QR_DESIGN.dotStyle,
    eyeStyle: eyeStyles.includes(raw.eyeStyle as QrEyeStyle)
      ? (raw.eyeStyle as QrEyeStyle)
      : DEFAULT_QR_DESIGN.eyeStyle,
    fgColor,
    fgAccentColor,
    useGradient: Boolean(raw.useGradient),
    bgColor,
    eyeColor,
    centerMode: centerModes.includes(raw.centerMode as QrCenterMode)
      ? (raw.centerMode as QrCenterMode)
      : DEFAULT_QR_DESIGN.centerMode,
    customLogoUrl:
      typeof raw.customLogoUrl === 'string' && /^https:\/\/[^\s]+$/i.test(raw.customLogoUrl.trim())
        ? raw.customLogoUrl.trim()
        : '',
    monogramText:
      typeof raw.monogramText === 'string'
        ? raw.monogramText.trim().slice(0, 4).toUpperCase()
        : DEFAULT_QR_DESIGN.monogramText,
    frameStyle: frameStyles.includes(raw.frameStyle as QrFrameStyle)
      ? (raw.frameStyle as QrFrameStyle)
      : DEFAULT_QR_DESIGN.frameStyle,
    frameLabel:
      typeof raw.frameLabel === 'string'
        ? raw.frameLabel.trim().slice(0, 24).toUpperCase()
        : DEFAULT_QR_DESIGN.frameLabel,
    applyToCertificates: Boolean(raw.applyToCertificates),
    applyToTableTents: raw.applyToTableTents !== false,
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return [r, g, b];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Returns WCAG contrast ratio (1..21) between two 6-digit hex colors.
 * QR scanners reliably decode >= 4.5:1 (ideally >= 7:1).
 */
export function getQrContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(safeHex(fgHex, '#141923'));
  const l2 = relativeLuminance(safeHex(bgHex, '#FFFFFF'));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function isFinderModule(row: number, col: number, count: number): boolean {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= count - 7;
  const inBottomLeft = row >= count - 7 && col < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

function renderFinderEye(
  x: number,
  y: number,
  unit: number,
  style: QrEyeStyle,
  eyeColor: string,
  bgColor: string
): string {
  const outerSize = unit * 7;
  const innerCut = unit * 5;
  const dotSize = unit * 3;
  const cx = x + outerSize / 2;
  const cy = y + outerSize / 2;

  if (style === 'circle') {
    return [
      `<circle cx="${cx}" cy="${cy}" r="${outerSize / 2}" fill="${eyeColor}" />`,
      `<circle cx="${cx}" cy="${cy}" r="${innerCut / 2}" fill="${bgColor}" />`,
      `<circle cx="${cx}" cy="${cy}" r="${dotSize / 2}" fill="${eyeColor}" />`,
    ].join('');
  }

  const outerRx = style === 'rounded' ? unit * 1.8 : 0;
  const innerRx = style === 'rounded' ? unit * 1.15 : 0;
  const dotRx = style === 'rounded' ? unit * 0.85 : 0;

  return [
    `<rect x="${x}" y="${y}" width="${outerSize}" height="${outerSize}" rx="${outerRx}" fill="${eyeColor}" />`,
    `<rect x="${x + unit}" y="${y + unit}" width="${innerCut}" height="${innerCut}" rx="${innerRx}" fill="${bgColor}" />`,
    `<rect x="${x + unit * 2}" y="${y + unit * 2}" width="${dotSize}" height="${dotSize}" rx="${dotRx}" fill="${eyeColor}" />`,
  ].join('');
}

function renderDataModule(
  x: number,
  y: number,
  unit: number,
  style: QrDotStyle,
  fill: string
): string {
  if (style === 'dots') {
    const r = (unit * 0.44).toFixed(2);
    const cx = (x + unit / 2).toFixed(2);
    const cy = (y + unit / 2).toFixed(2);
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" />`;
  }
  if (style === 'diamond') {
    const pad = unit * 0.06;
    const cx = x + unit / 2;
    const cy = y + unit / 2;
    const pts = [
      `${cx.toFixed(2)},${(y + pad).toFixed(2)}`,
      `${(x + unit - pad).toFixed(2)},${cy.toFixed(2)}`,
      `${cx.toFixed(2)},${(y + unit - pad).toFixed(2)}`,
      `${(x + pad).toFixed(2)},${cy.toFixed(2)}`,
    ].join(' ');
    return `<polygon points="${pts}" fill="${fill}" />`;
  }
  if (style === 'classy') {
    const pad = unit * 0.06;
    const s = unit - pad * 2;
    const rx = s * 0.45;
    const x0 = x + pad;
    const y0 = y + pad;
    // Asymmetric diagonal rounded corners (top-left & bottom-right rounded)
    const d = [
      `M ${(x0 + rx).toFixed(2)} ${y0.toFixed(2)}`,
      `H ${(x0 + s).toFixed(2)}`,
      `V ${(y0 + s - rx).toFixed(2)}`,
      `Q ${(x0 + s).toFixed(2)} ${(y0 + s).toFixed(2)} ${(x0 + s - rx).toFixed(2)} ${(y0 + s).toFixed(2)}`,
      `H ${x0.toFixed(2)}`,
      `V ${(y0 + rx).toFixed(2)}`,
      `Q ${x0.toFixed(2)} ${y0.toFixed(2)} ${(x0 + rx).toFixed(2)} ${y0.toFixed(2)}`,
      'Z',
    ].join(' ');
    return `<path d="${d}" fill="${fill}" />`;
  }
  if (style === 'rounded') {
    const pad = unit * 0.06;
    const s = (unit - pad * 2).toFixed(2);
    const rx = (unit * 0.3).toFixed(2);
    return `<rect x="${(x + pad).toFixed(2)}" y="${(y + pad).toFixed(2)}" width="${s}" height="${s}" rx="${rx}" fill="${fill}" />`;
  }
  // square
  return `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(unit + 0.25).toFixed(2)}" height="${(unit + 0.25).toFixed(2)}" fill="${fill}" />`;
}

export interface BuildVisualQrSvgParams {
  data: string;
  design?: Partial<QrDesignConfig> | null;
  /** Optional inline data URI (base64) or safe URL for center logo rendering */
  logoDataUri?: string | null;
  size?: number;
}

/**
 * Generates a self-contained, scannable styled SVG string for the given QR payload.
 * Uses ECC Level H whenever a center logo/monogram is active.
 */
export function buildVisualQrSvg(params: BuildVisualQrSvgParams): string {
  const { data, logoDataUri = null, size = 360 } = params;
  const design = normalizeQrDesign(params.design);

  const wantsLogo =
    design.enabled &&
    (design.centerMode === 'event_logo' || design.centerMode === 'custom_logo') &&
    Boolean(logoDataUri);
  const wantsMonogram =
    design.enabled &&
    design.centerMode === 'monogram' &&
    Boolean((design.monogramText || '').trim());
  const hasCenterOverlay = wantsLogo || wantsMonogram;

  const qr = QRCode.create(data || 'https://marvelzhack.vercel.app', {
    errorCorrectionLevel: hasCenterOverlay || design.enabled ? 'H' : 'M',
  });

  const count = qr.modules.size;
  const quietModules = design.frameStyle === 'none' ? 2.5 : 3;
  const captionHeight =
    design.enabled && design.frameStyle === 'badge_bottom' && design.frameLabel ? Math.round(size * 0.125) : 0;

  const qrBoxSize = size;
  const totalHeight = qrBoxSize + captionHeight;
  const unit = qrBoxSize / (count + quietModules * 2);
  const offset = quietModules * unit;

  const fgColor = design.enabled ? design.fgColor : '#141923';
  const bgColor = design.enabled ? design.bgColor : '#F5F2E9';
  const eyeColor = design.enabled ? design.eyeColor || fgColor : '#141923';
  const dotStyle: QrDotStyle = design.enabled ? design.dotStyle : 'square';
  const eyeStyle: QrEyeStyle = design.enabled ? design.eyeStyle : 'square';

  const useGrad = design.enabled && design.useGradient && Boolean(design.fgAccentColor);
  const moduleFill = useGrad ? 'url(#vqr-grad)' : fgColor;

  // Center safe cutout radius (about 20% of QR matrix width so ECC H stays well under 30% limit)
  const centerStart = Math.floor(count * 0.39);
  const centerEnd = Math.ceil(count * 0.61);

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${qrBoxSize}" height="${totalHeight}" viewBox="0 0 ${qrBoxSize} ${totalHeight}" role="img" aria-label="QR Code">`
  );

  const defs: string[] = [];
  if (useGrad) {
    defs.push(
      `<linearGradient id="vqr-grad" x1="0%" y1="0%" x2="100%" y2="100%">` +
        `<stop offset="0%" stop-color="${fgColor}" />` +
        `<stop offset="100%" stop-color="${design.fgAccentColor}" />` +
        `</linearGradient>`
    );
  }
  if (wantsLogo && logoDataUri) {
    const badgeSize = (centerEnd - centerStart) * unit;
    const badgeX = offset + centerStart * unit;
    const badgeY = offset + centerStart * unit;
    const imgPad = badgeSize * 0.14;
    const imgSize = badgeSize - imgPad * 2;
    const imgRx = imgSize * 0.2;
    defs.push(
      `<clipPath id="vqr-logo-clip"><rect x="${(badgeX + imgPad).toFixed(2)}" y="${(badgeY + imgPad).toFixed(2)}" width="${imgSize.toFixed(2)}" height="${imgSize.toFixed(2)}" rx="${imgRx.toFixed(2)}" /></clipPath>`
    );
  }
  if (defs.length > 0) {
    parts.push(`<defs>${defs.join('')}</defs>`);
  }

  // Outer card background
  const cardRx = design.enabled && design.frameStyle !== 'none' ? Math.round(size * 0.055) : 0;
  parts.push(
    `<rect x="0" y="0" width="${qrBoxSize}" height="${totalHeight}" rx="${cardRx}" fill="${bgColor}" />`
  );

  // Subtle card border when framed
  if (design.enabled && design.frameStyle !== 'none') {
    parts.push(
      `<rect x="1.5" y="1.5" width="${qrBoxSize - 3}" height="${totalHeight - 3}" rx="${Math.max(0, cardRx - 1)}" fill="none" stroke="${fgColor}" stroke-opacity="0.16" stroke-width="2" />`
    );
  }

  // 3 Finder Eyes
  parts.push(renderFinderEye(offset, offset, unit, eyeStyle, eyeColor, bgColor));
  parts.push(
    renderFinderEye(offset + (count - 7) * unit, offset, unit, eyeStyle, eyeColor, bgColor)
  );
  parts.push(
    renderFinderEye(offset, offset + (count - 7) * unit, unit, eyeStyle, eyeColor, bgColor)
  );

  // Data modules
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (!qr.modules.get(r, c)) continue;
      if (isFinderModule(r, c, count)) continue;
      if (hasCenterOverlay && r >= centerStart && r < centerEnd && c >= centerStart && c < centerEnd) {
        continue;
      }
      parts.push(renderDataModule(offset + c * unit, offset + r * unit, unit, dotStyle, moduleFill));
    }
  }

  // Center badge (logo or monogram)
  if (hasCenterOverlay) {
    const badgeSize = (centerEnd - centerStart) * unit;
    const badgeX = offset + centerStart * unit;
    const badgeY = offset + centerStart * unit;
    const badgeRx = badgeSize * 0.24;

    parts.push(
      `<rect x="${badgeX.toFixed(2)}" y="${badgeY.toFixed(2)}" width="${badgeSize.toFixed(2)}" height="${badgeSize.toFixed(2)}" rx="${badgeRx.toFixed(2)}" fill="${bgColor}" stroke="${eyeColor}" stroke-opacity="0.22" stroke-width="2" />`
    );

    if (wantsLogo && logoDataUri) {
      const imgPad = badgeSize * 0.14;
      const imgSize = badgeSize - imgPad * 2;
      parts.push(
        `<image href="${escapeXml(logoDataUri)}" x="${(badgeX + imgPad).toFixed(2)}" y="${(badgeY + imgPad).toFixed(2)}" width="${imgSize.toFixed(2)}" height="${imgSize.toFixed(2)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#vqr-logo-clip)" />`
      );
    } else if (wantsMonogram) {
      const mono = escapeXml((design.monogramText || 'HX').slice(0, 4).toUpperCase());
      const fontSize = Math.round(badgeSize * (mono.length <= 2 ? 0.42 : mono.length === 3 ? 0.34 : 0.27));
      const cx = (badgeX + badgeSize / 2).toFixed(2);
      const cy = (badgeY + badgeSize / 2 + fontSize * 0.35).toFixed(2);
      parts.push(
        `<text x="${cx}" y="${cy}" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-weight="800" font-size="${fontSize}" fill="${eyeColor}" letter-spacing="0.06em">${mono}</text>`
      );
    }
  }

  // Bottom caption bar
  if (captionHeight > 0 && design.frameLabel) {
    const barY = qrBoxSize - 2;
    const barH = captionHeight + 2;
    const labelText = escapeXml(design.frameLabel.slice(0, 24).toUpperCase());
    const fontSize = Math.max(11, Math.round(size * 0.044));
    parts.push(
      `<rect x="12" y="${barY}" width="${qrBoxSize - 24}" height="${barH - 10}" rx="${Math.round(barH * 0.24)}" fill="${eyeColor}" />`
    );
    parts.push(
      `<text x="${(qrBoxSize / 2).toFixed(2)}" y="${(barY + (barH - 10) / 2 + fontSize * 0.35).toFixed(2)}" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-weight="700" font-size="${fontSize}" fill="${bgColor}" letter-spacing="0.14em">${labelText}</text>`
    );
  }

  parts.push('</svg>');
  return parts.join('');
}

export function visualQrSvgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Resolves which remote logo URL should be used based on centerMode.
 */
export function resolveQrLogoUrl(
  design?: Partial<QrDesignConfig> | null,
  eventLogoUrl?: string | null
): string | null {
  const norm = normalizeQrDesign(design);
  if (!norm.enabled) return null;
  if (norm.centerMode === 'custom_logo' && norm.customLogoUrl) {
    return norm.customLogoUrl;
  }
  if (norm.centerMode === 'event_logo' && eventLogoUrl && /^https:\/\/[^\s]+$/i.test(eventLogoUrl.trim())) {
    return eventLogoUrl.trim();
  }
  return null;
}

/**
 * Browser-only helper: renders the Visual QR SVG (with optional remote logo inlined via fetch)
 * onto an offscreen canvas and returns a crisp PNG data URL for <img>, downloads, jsPDF, or canvas overlays.
 */
export async function renderVisualQrToPngDataUrlClient(params: {
  data: string;
  design?: Partial<QrDesignConfig> | null;
  eventLogoUrl?: string | null;
  size?: number;
}): Promise<string> {
  const { data, eventLogoUrl, size = 360 } = params;
  const design = normalizeQrDesign(params.design);

  if (!design.enabled) {
    return QRCode.toDataURL(data, {
      width: size,
      margin: 2,
      color: { dark: '#141923', light: '#F5F2E9' },
    });
  }

  let logoDataUri: string | null = null;
  const logoUrl = resolveQrLogoUrl(design, eventLogoUrl);
  if (logoUrl && typeof window !== 'undefined') {
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 3000);
      const res = await fetch(logoUrl, { mode: 'cors', signal: controller.signal });
      window.clearTimeout(timeout);
      if (res.ok) {
        const blob = await res.blob();
        if (blob.size <= 1_000_000 && blob.type.startsWith('image/')) {
          logoDataUri = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Failed to read logo'));
            reader.readAsDataURL(blob);
          });
        }
      }
    } catch {
      // Ignore CORS/network errors and render cleanly without logo
      logoDataUri = null;
    }
  }

  const svg = buildVisualQrSvg({ data, design, logoDataUri, size });
  const svgUrl = visualQrSvgToDataUrl(svg);

  if (typeof document === 'undefined') {
    return svgUrl;
  }

  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to load SVG into image'));
      img.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    const pixelRatio = 2;
    canvas.width = img.naturalWidth * pixelRatio || size * pixelRatio;
    canvas.height = img.naturalHeight * pixelRatio || size * pixelRatio;
    const ctx = canvas.getContext('2d');
    if (!ctx) return svgUrl;

    ctx.scale(pixelRatio, pixelRatio);
    ctx.drawImage(img, 0, 0, canvas.width / pixelRatio, canvas.height / pixelRatio);
    return canvas.toDataURL('image/png', 1.0);
  } catch {
    return svgUrl;
  }
}
