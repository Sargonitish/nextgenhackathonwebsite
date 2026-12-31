import QRCode from 'qrcode';
import { z } from 'zod';
import type {
  QrCenterMode,
  QrDesignConfig,
  QrDotStyle,
  QrEyeStyle,
  QrFrameStyle,
  QrPresentationMode,
  QrPresetId,
  QrSubjectArea,
} from '@/db/schema';

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

const safeHttpsUrlSchema = z
  .string()
  .trim()
  .max(600)
  .refine(
    (val) => !val || /^https:\/\/[^\s]+$/i.test(val),
    'Image URL must be a valid HTTPS link'
  )
  .optional()
  .or(z.literal(''));

export const qrDesignSchema = z.object({
  enabled: z.boolean().default(true),
  preset: z
    .enum(['studio_ink', 'clean_minimal', 'rounded_tech', 'signal_dark', 'custom'])
    .default('studio_ink'),
  presentationMode: z.enum(['card', 'stamp']).optional().default('card'),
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
  customLogoUrl: safeHttpsUrlSchema,
  monogramText: z.string().trim().max(4, 'Monogram must be 4 characters or fewer').optional(),
  frameStyle: z.enum(['none', 'card', 'badge_bottom']).default('badge_bottom'),
  frameLabel: z.string().trim().max(24, 'Frame caption must be 24 characters or fewer').optional(),
  // Full-canvas custom artwork controls
  backgroundImageUrl: safeHttpsUrlSchema,
  imageZoom: z.number().min(0.5).max(2.5).optional().default(1),
  imagePosX: z.number().min(-50).max(50).optional().default(0),
  imagePosY: z.number().min(-50).max(50).optional().default(0),
  imageBrightness: z.number().min(0.5).max(1.5).optional().default(1),
  imageContrast: z.number().min(0.5).max(1.5).optional().default(1),
  imageSaturation: z.number().min(0).max(2).optional().default(1),
  imageOpacity: z.number().min(0.2).max(1).optional().default(1),
  // Subject masking controls
  subjectArea: z.enum(['ellipse', 'rectangle', 'off']).optional().default('ellipse'),
  subjectPosX: z.number().min(-50).max(50).optional().default(0),
  subjectPosY: z.number().min(-50).max(50).optional().default(8),
  subjectWidth: z.number().min(15).max(95).optional().default(58),
  subjectHeight: z.number().min(15).max(95).optional().default(80),
  subjectSoftEdge: z.number().min(0).max(100).optional().default(35),
  dotsOnSubject: z.number().min(10).max(100).optional().default(40),
  dotsOnBackground: z.number().min(30).max(100).optional().default(100),
  scanProtection: z.number().min(0).max(100).optional().default(50),
  applyToCertificates: z.boolean().default(false),
  applyToTableTents: z.boolean().default(true),
});

export const DEFAULT_QR_DESIGN: QrDesignConfig = {
  enabled: true,
  preset: 'studio_ink',
  presentationMode: 'card',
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
  backgroundImageUrl: '',
  imageZoom: 1,
  imagePosX: 0,
  imagePosY: 0,
  imageBrightness: 1,
  imageContrast: 1,
  imageSaturation: 1,
  imageOpacity: 1,
  subjectArea: 'ellipse',
  subjectPosX: 0,
  subjectPosY: 8,
  subjectWidth: 58,
  subjectHeight: 80,
  subjectSoftEdge: 35,
  dotsOnSubject: 40,
  dotsOnBackground: 100,
  scanProtection: 50,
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
      ...DEFAULT_QR_DESIGN,
      preset: 'clean_minimal',
      dotStyle: 'dots',
      eyeStyle: 'circle',
      fgColor: '#0F172A',
      fgAccentColor: '#2563EB',
      useGradient: false,
      bgColor: '#FFFFFF',
      eyeColor: '#0F172A',
      centerMode: 'event_logo',
      frameStyle: 'card',
      frameLabel: 'OFFICIAL PASS',
    },
  },
  {
    id: 'rounded_tech',
    name: 'Rounded Tech',
    description: 'Subtle ink-to-orange gradient with classy diagonal modules',
    config: {
      ...DEFAULT_QR_DESIGN,
      preset: 'rounded_tech',
      dotStyle: 'classy',
      eyeStyle: 'rounded',
      fgColor: '#111827',
      fgAccentColor: '#C2410C',
      useGradient: true,
      bgColor: '#FFFFFF',
      eyeColor: '#111827',
      centerMode: 'monogram',
      frameStyle: 'badge_bottom',
      frameLabel: 'VERIFY ENTRY',
    },
  },
  {
    id: 'signal_dark',
    name: 'Signal Dark',
    description: 'Architectural dark obsidian card with high-contrast ivory modules',
    config: {
      ...DEFAULT_QR_DESIGN,
      preset: 'signal_dark',
      dotStyle: 'diamond',
      eyeStyle: 'square',
      fgColor: '#F5F2E9',
      fgAccentColor: '#E6F000',
      useGradient: true,
      bgColor: '#0A0B0F',
      eyeColor: '#E6F000',
      centerMode: 'monogram',
      frameStyle: 'badge_bottom',
      frameLabel: 'HACKX PASS',
    },
  },
];

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function safeHex(val: unknown, fallback: string): string {
  return typeof val === 'string' && HEX_COLOR_RE.test(val.trim())
    ? val.trim().toUpperCase()
    : fallback;
}

export function normalizeQrDesign(raw?: Partial<QrDesignConfig> | null): QrDesignConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_QR_DESIGN };
  }
  const dotStyles: QrDotStyle[] = ['square', 'rounded', 'dots', 'diamond', 'classy'];
  const eyeStyles: QrEyeStyle[] = ['square', 'rounded', 'circle'];
  const centerModes: QrCenterMode[] = ['none', 'event_logo', 'custom_logo', 'monogram'];
  const frameStyles: QrFrameStyle[] = ['none', 'card', 'badge_bottom'];
  const presentationModes: QrPresentationMode[] = ['card', 'stamp'];
  const subjectAreas: QrSubjectArea[] = ['ellipse', 'rectangle', 'off'];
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
    presentationMode: presentationModes.includes(raw.presentationMode as QrPresentationMode)
      ? (raw.presentationMode as QrPresentationMode)
      : 'card',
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
    backgroundImageUrl:
      typeof raw.backgroundImageUrl === 'string' &&
      /^https:\/\/[^\s]+$/i.test(raw.backgroundImageUrl.trim())
        ? raw.backgroundImageUrl.trim()
        : '',
    imageZoom: clampNum(raw.imageZoom, 0.5, 2.5, 1),
    imagePosX: clampNum(raw.imagePosX, -50, 50, 0),
    imagePosY: clampNum(raw.imagePosY, -50, 50, 0),
    imageBrightness: clampNum(raw.imageBrightness, 0.5, 1.5, 1),
    imageContrast: clampNum(raw.imageContrast, 0.5, 1.5, 1),
    imageSaturation: clampNum(raw.imageSaturation, 0, 2, 1),
    imageOpacity: clampNum(raw.imageOpacity, 0.2, 1, 1),
    subjectArea: subjectAreas.includes(raw.subjectArea as QrSubjectArea)
      ? (raw.subjectArea as QrSubjectArea)
      : 'ellipse',
    subjectPosX: clampNum(raw.subjectPosX, -50, 50, 0),
    subjectPosY: clampNum(raw.subjectPosY, -50, 50, 8),
    subjectWidth: clampNum(raw.subjectWidth, 15, 95, 58),
    subjectHeight: clampNum(raw.subjectHeight, 15, 95, 80),
    subjectSoftEdge: clampNum(raw.subjectSoftEdge, 0, 100, 35),
    dotsOnSubject: clampNum(raw.dotsOnSubject, 10, 100, 40),
    dotsOnBackground: clampNum(raw.dotsOnBackground, 30, 100, 100),
    scanProtection: clampNum(raw.scanProtection, 0, 100, 50),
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

/**
 * Computes subject mask influence [0..1] at normalized QR coordinate (nx, ny) in [0..1].
 * 1 = deep inside the subject region; 0 = outside in the background.
 */
export function computeSubjectInfluence(
  nx: number,
  ny: number,
  design: QrDesignConfig
): number {
  const area = design.subjectArea ?? 'ellipse';
  if (area === 'off') return 0;

  const cx = 0.5 + (design.subjectPosX ?? 0) / 100;
  const cy = 0.5 + (design.subjectPosY ?? 8) / 100;
  const rx = Math.max(0.05, (design.subjectWidth ?? 58) / 200);
  const ry = Math.max(0.05, (design.subjectHeight ?? 80) / 200);

  const dx = Math.abs(nx - cx) / rx;
  const dy = Math.abs(ny - cy) / ry;

  const dist = area === 'ellipse' ? Math.hypot(dx, dy) : Math.max(dx, dy);
  const feather = Math.max(0.02, ((design.subjectSoftEdge ?? 35) / 100) * 0.65);

  const inner = Math.max(0, 1 - feather);
  const outer = 1 + feather * 0.45;
  if (dist <= inner) return 1;
  if (dist >= outer) return 0;

  const t = (dist - inner) / (outer - inner);
  // Smoothstep falloff
  return 1 - t * t * (3 - 2 * t);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function isFinderZone(row: number, col: number, count: number, includeSeparator = false): boolean {
  const span = includeSeparator ? 8 : 7;
  const inTopLeft = row < span && col < span;
  const inTopRight = row < span && col >= count - span;
  const inBottomLeft = row >= count - span && col < span;
  return inTopLeft || inTopRight || inBottomLeft;
}

function isTimingModule(row: number, col: number): boolean {
  return row === 6 || col === 6;
}

function renderFinderEye(
  x: number,
  y: number,
  unit: number,
  style: QrEyeStyle,
  eyeColor: string,
  bgColor: string,
  withQuietBacking: boolean
): string {
  const outerSize = unit * 7;
  const innerCut = unit * 5;
  const dotSize = unit * 3;
  const cx = x + outerSize / 2;
  const cy = y + outerSize / 2;

  const backing = withQuietBacking
    ? `<rect x="${(x - unit * 0.55).toFixed(2)}" y="${(y - unit * 0.55).toFixed(2)}" width="${(outerSize + unit * 1.1).toFixed(2)}" height="${(outerSize + unit * 1.1).toFixed(2)}" rx="${(style === 'circle' ? outerSize * 0.5 : unit * 1.4).toFixed(2)}" fill="${bgColor}" fill-opacity="0.96" />`
    : '';

  if (style === 'circle') {
    return (
      backing +
      [
        `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(outerSize / 2).toFixed(2)}" fill="${eyeColor}" />`,
        `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(innerCut / 2).toFixed(2)}" fill="${bgColor}" />`,
        `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(dotSize / 2).toFixed(2)}" fill="${eyeColor}" />`,
      ].join('')
    );
  }

  const outerRx = style === 'rounded' ? unit * 1.8 : 0;
  const innerRx = style === 'rounded' ? unit * 1.15 : 0;
  const dotRx = style === 'rounded' ? unit * 0.85 : 0;

  return (
    backing +
    [
      `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${outerSize.toFixed(2)}" height="${outerSize.toFixed(2)}" rx="${outerRx.toFixed(2)}" fill="${eyeColor}" />`,
      `<rect x="${(x + unit).toFixed(2)}" y="${(y + unit).toFixed(2)}" width="${innerCut.toFixed(2)}" height="${innerCut.toFixed(2)}" rx="${innerRx.toFixed(2)}" fill="${bgColor}" />`,
      `<rect x="${(x + unit * 2).toFixed(2)}" y="${(y + unit * 2).toFixed(2)}" width="${dotSize.toFixed(2)}" height="${dotSize.toFixed(2)}" rx="${dotRx.toFixed(2)}" fill="${eyeColor}" />`,
    ].join('')
  );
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
  return `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(unit + 0.25).toFixed(2)}" height="${(unit + 0.25).toFixed(2)}" fill="${fill}" />`;
}

export interface BuildVisualQrSvgParams {
  data: string;
  design?: Partial<QrDesignConfig> | null;
  /** Optional inline data URI (base64) for center logo rendering */
  logoDataUri?: string | null;
  /** Optional pre-transformed inline data URI for full-canvas artwork mode */
  backgroundImageDataUri?: string | null;
  /** Preview-only dashed subject outline (always false in exported tickets/emails) */
  showSubjectOutline?: boolean;
  size?: number;
}

/**
 * Generates a self-contained, scannable styled SVG string for the given QR payload.
 * Supports both classic styled QR mode and full-canvas Visual QR Artwork mode with
 * subject masking, adaptive micro-dots, scan protection, and Card/Stamp presentation.
 */
export function buildVisualQrSvg(params: BuildVisualQrSvgParams): string {
  const {
    data,
    logoDataUri = null,
    backgroundImageDataUri = null,
    showSubjectOutline = false,
    size = 360,
  } = params;
  const design = normalizeQrDesign(params.design);

  const hasArtwork = design.enabled && Boolean(backgroundImageDataUri);
  const isStamp = design.enabled && design.presentationMode === 'stamp';

  const wantsLogo =
    design.enabled &&
    !hasArtwork &&
    (design.centerMode === 'event_logo' || design.centerMode === 'custom_logo') &&
    Boolean(logoDataUri);
  const wantsMonogram =
    design.enabled &&
    !hasArtwork &&
    design.centerMode === 'monogram' &&
    Boolean((design.monogramText || '').trim());
  const hasCenterOverlay = wantsLogo || wantsMonogram;

  const qr = QRCode.create(data || 'https://marvelzhack.vercel.app', {
    errorCorrectionLevel: hasArtwork || hasCenterOverlay || design.enabled ? 'H' : 'M',
  });

  const count = qr.modules.size;
  const quietModules = isStamp ? 2 : design.frameStyle === 'none' ? 2.5 : 3;
  const captionHeight =
    design.enabled && !isStamp && design.frameStyle === 'badge_bottom' && design.frameLabel
      ? Math.round(size * 0.125)
      : 0;

  const qrBoxSize = size;
  const totalHeight = qrBoxSize + captionHeight;
  const unit = qrBoxSize / (count + quietModules * 2);
  const offset = quietModules * unit;
  const matrixSpan = count * unit;

  const fgColor = design.enabled ? design.fgColor : '#141923';
  const bgColor = design.enabled ? design.bgColor : '#F5F2E9';
  const eyeColor = design.enabled ? design.eyeColor || fgColor : '#141923';
  const dotStyle: QrDotStyle = design.enabled ? design.dotStyle : 'square';
  const eyeStyle: QrEyeStyle = design.enabled ? design.eyeStyle : 'square';

  const useGrad = design.enabled && design.useGradient && Boolean(design.fgAccentColor);
  const moduleFill = useGrad ? 'url(#vqr-grad)' : fgColor;

  const centerStart = Math.floor(count * 0.39);
  const centerEnd = Math.ceil(count * 0.61);

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${qrBoxSize}" height="${totalHeight}" viewBox="0 0 ${qrBoxSize} ${totalHeight}" role="img" aria-label="QR Code">`
  );

  const cardRx =
    design.enabled && !isStamp && design.frameStyle !== 'none' ? Math.round(size * 0.055) : 0;

  const defs: string[] = [];
  if (useGrad) {
    defs.push(
      `<linearGradient id="vqr-grad" x1="0%" y1="0%" x2="100%" y2="100%">` +
        `<stop offset="0%" stop-color="${fgColor}" />` +
        `<stop offset="100%" stop-color="${design.fgAccentColor}" />` +
        `</linearGradient>`
    );
  }
  if (hasArtwork) {
    const artRx = isStamp ? 0 : Math.max(0, Math.round(size * 0.03));
    const artX = isStamp ? 0 : offset - unit * 0.5;
    const artY = isStamp ? 0 : offset - unit * 0.5;
    const artW = isStamp ? qrBoxSize : matrixSpan + unit;
    const artH = isStamp ? qrBoxSize : matrixSpan + unit;
    defs.push(
      `<clipPath id="vqr-art-clip"><rect x="${artX.toFixed(2)}" y="${artY.toFixed(2)}" width="${artW.toFixed(2)}" height="${artH.toFixed(2)}" rx="${artRx}" /></clipPath>`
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
  parts.push(
    `<rect x="0" y="0" width="${qrBoxSize}" height="${totalHeight}" rx="${cardRx}" fill="${bgColor}" />`
  );

  // Full-canvas Visual QR Artwork layer
  if (hasArtwork && backgroundImageDataUri) {
    const artX = isStamp ? 0 : offset - unit * 0.5;
    const artY = isStamp ? 0 : offset - unit * 0.5;
    const artW = isStamp ? qrBoxSize : matrixSpan + unit;
    const artH = isStamp ? qrBoxSize : matrixSpan + unit;
    const imgOpacity = clampNum(design.imageOpacity, 0.2, 1, 1);

    parts.push(
      `<image href="${escapeXml(backgroundImageDataUri)}" x="${artX.toFixed(2)}" y="${artY.toFixed(2)}" width="${artW.toFixed(2)}" height="${artH.toFixed(2)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#vqr-art-clip)" opacity="${imgOpacity.toFixed(2)}" />`
    );

    // Optional soft wash when imageOpacity < 1 or high scan protection
    const washOpacity = Math.max(0, 1 - imgOpacity) * 0.45;
    if (washOpacity > 0.01) {
      parts.push(
        `<rect x="${artX.toFixed(2)}" y="${artY.toFixed(2)}" width="${artW.toFixed(2)}" height="${artH.toFixed(2)}" clip-path="url(#vqr-art-clip)" fill="${bgColor}" fill-opacity="${washOpacity.toFixed(2)}" />`
      );
    }
  }

  // Subtle card border when framed (Card mode)
  if (design.enabled && !isStamp && design.frameStyle !== 'none') {
    parts.push(
      `<rect x="1.5" y="1.5" width="${qrBoxSize - 3}" height="${totalHeight - 3}" rx="${Math.max(0, cardRx - 1)}" fill="none" stroke="${fgColor}" stroke-opacity="0.16" stroke-width="2" />`
    );
  }

  // 3 Finder Eyes (with crisp contrast quiet backing in artwork mode)
  parts.push(renderFinderEye(offset, offset, unit, eyeStyle, eyeColor, bgColor, hasArtwork));
  parts.push(
    renderFinderEye(offset + (count - 7) * unit, offset, unit, eyeStyle, eyeColor, bgColor, hasArtwork)
  );
  parts.push(
    renderFinderEye(offset, offset + (count - 7) * unit, unit, eyeStyle, eyeColor, bgColor, hasArtwork)
  );

  // Data modules
  if (hasArtwork) {
    const subjDots = clampNum(design.dotsOnSubject, 10, 100, 40) / 100;
    const bgDots = clampNum(design.dotsOnBackground, 30, 100, 100) / 100;
    const prot = clampNum(design.scanProtection, 0, 100, 50) / 100;

    // Base micro-dot radius scales with scanProtection (0.17..0.28 of unit => 34%..56% diameter)
    const minRadiusRatio = 0.16 + prot * 0.08;
    const maxRadiusRatio = 0.24 + prot * 0.1;

    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (isFinderZone(r, c, count, false)) continue;

        const isDark = Boolean(qr.modules.get(r, c));
        const cx = offset + (c + 0.5) * unit;
        const cy = offset + (r + 0.5) * unit;

        // Keep 1-module finder separator & timing tracks slightly stronger for fast lock-on
        const isStructural = isFinderZone(r, c, count, true) || isTimingModule(r, c);
        const nx = (c + 0.5) / count;
        const ny = (r + 0.5) / count;
        const subj = isStructural ? 0 : computeSubjectInfluence(nx, ny, design);

        const weight = subj * subjDots + (1 - subj) * bgDots;
        const radiusRatio = minRadiusRatio + (maxRadiusRatio - minRadiusRatio) * weight;
        const dotR = unit * (isStructural ? Math.max(radiusRatio, 0.26) : radiusRatio);
        const dotOpacity = isStructural
          ? 0.96
          : Math.min(1, 0.52 + prot * 0.35 + weight * 0.25);

        const fillColor = isDark ? moduleFill : bgColor;
        const haloColor = isDark ? bgColor : fgColor;

        // Subtle halo on strong scan protection improves decode on busy photo edges
        if (prot >= 0.45 && !isStructural) {
          parts.push(
            `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(dotR + unit * 0.05).toFixed(2)}" fill="${haloColor}" fill-opacity="${(prot * 0.28).toFixed(2)}" />`
          );
        }

        if (dotStyle === 'square' || dotStyle === 'rounded') {
          const side = dotR * 2;
          const rx = dotStyle === 'rounded' ? dotR * 0.55 : 0;
          parts.push(
            `<rect x="${(cx - dotR).toFixed(2)}" y="${(cy - dotR).toFixed(2)}" width="${side.toFixed(2)}" height="${side.toFixed(2)}" rx="${rx.toFixed(2)}" fill="${fillColor}" fill-opacity="${dotOpacity.toFixed(2)}" />`
          );
        } else if (dotStyle === 'diamond') {
          const pts = [
            `${cx.toFixed(2)},${(cy - dotR * 1.1).toFixed(2)}`,
            `${(cx + dotR * 1.1).toFixed(2)},${cy.toFixed(2)}`,
            `${cx.toFixed(2)},${(cy + dotR * 1.1).toFixed(2)}`,
            `${(cx - dotR * 1.1).toFixed(2)},${cy.toFixed(2)}`,
          ].join(' ');
          parts.push(
            `<polygon points="${pts}" fill="${fillColor}" fill-opacity="${dotOpacity.toFixed(2)}" />`
          );
        } else {
          parts.push(
            `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${dotR.toFixed(2)}" fill="${fillColor}" fill-opacity="${dotOpacity.toFixed(2)}" />`
          );
        }
      }
    }

    // Preview-only dashed subject outline
    if (showSubjectOutline && (design.subjectArea ?? 'ellipse') !== 'off') {
      const scx = offset + (0.5 + (design.subjectPosX ?? 0) / 100) * matrixSpan;
      const scy = offset + (0.5 + (design.subjectPosY ?? 8) / 100) * matrixSpan;
      const srx = ((design.subjectWidth ?? 58) / 200) * matrixSpan;
      const sry = ((design.subjectHeight ?? 80) / 200) * matrixSpan;
      if (design.subjectArea === 'rectangle') {
        parts.push(
          `<rect x="${(scx - srx).toFixed(2)}" y="${(scy - sry).toFixed(2)}" width="${(srx * 2).toFixed(2)}" height="${(sry * 2).toFixed(2)}" rx="8" fill="none" stroke="#E6F000" stroke-width="2" stroke-dasharray="6 4" />`
        );
      } else {
        parts.push(
          `<ellipse cx="${scx.toFixed(2)}" cy="${scy.toFixed(2)}" rx="${srx.toFixed(2)}" ry="${sry.toFixed(2)}" fill="none" stroke="#E6F000" stroke-width="2" stroke-dasharray="6 4" />`
        );
      }
    }
  } else {
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (!qr.modules.get(r, c)) continue;
        if (isFinderZone(r, c, count, false)) continue;
        if (
          hasCenterOverlay &&
          r >= centerStart &&
          r < centerEnd &&
          c >= centerStart &&
          c < centerEnd
        ) {
          continue;
        }
        parts.push(
          renderDataModule(offset + c * unit, offset + r * unit, unit, dotStyle, moduleFill)
        );
      }
    }
  }

  // Center badge (logo or monogram: standard mode)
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
      const fontSize = Math.round(
        badgeSize * (mono.length <= 2 ? 0.42 : mono.length === 3 ? 0.34 : 0.27)
      );
      const cx = (badgeX + badgeSize / 2).toFixed(2);
      const cy = (badgeY + badgeSize / 2 + fontSize * 0.35).toFixed(2);
      parts.push(
        `<text x="${cx}" y="${cy}" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-weight="800" font-size="${fontSize}" fill="${eyeColor}" letter-spacing="0.06em">${mono}</text>`
      );
    }
  }

  // Bottom caption bar (Card mode only)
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

export function resolveQrLogoUrl(
  design?: Partial<QrDesignConfig> | null,
  eventLogoUrl?: string | null
): string | null {
  const norm = normalizeQrDesign(design);
  if (!norm.enabled) return null;
  if (norm.centerMode === 'custom_logo' && norm.customLogoUrl) {
    return norm.customLogoUrl;
  }
  if (
    norm.centerMode === 'event_logo' &&
    eventLogoUrl &&
    /^https:\/\/[^\s]+$/i.test(eventLogoUrl.trim())
  ) {
    return eventLogoUrl.trim();
  }
  return null;
}

async function fetchImageAsDataUrlClient(url: string, maxBytes = 2_500_000): Promise<string | null> {
  if (!url || typeof window === 'undefined') return null;
  if (url.startsWith('data:image/')) return url;
  try {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 3500);
    const res = await fetch(url, { mode: 'cors', signal: controller.signal });
    window.clearTimeout(timeout);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (blob.size === 0 || blob.size > maxBytes || !blob.type.startsWith('image/')) return null;
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read image'));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Browser-only helper: applies Zoom, Position X/Y, Brightness, Contrast, and Saturation
 * to a background artwork image on an offscreen canvas and returns a crisp PNG data URI.
 */
export async function prepareArtworkDataUriClient(
  imageUrl: string,
  design: QrDesignConfig,
  boxSize = 480
): Promise<string | null> {
  if (!imageUrl || typeof document === 'undefined') return null;
  const rawDataUri = await fetchImageAsDataUrlClient(imageUrl, 3_000_000);
  if (!rawDataUri) return null;

  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Artwork load failed'));
      img.src = rawDataUri;
    });

    const canvas = document.createElement('canvas');
    canvas.width = boxSize;
    canvas.height = boxSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawDataUri;

    const zoom = clampNum(design.imageZoom, 0.5, 2.5, 1);
    const posX = clampNum(design.imagePosX, -50, 50, 0) / 100;
    const posY = clampNum(design.imagePosY, -50, 50, 0) / 100;
    const bright = clampNum(design.imageBrightness, 0.5, 1.5, 1);
    const contr = clampNum(design.imageContrast, 0.5, 1.5, 1);
    const sat = clampNum(design.imageSaturation, 0, 2, 1);

    ctx.fillStyle = design.bgColor || '#FFFFFF';
    ctx.fillRect(0, 0, boxSize, boxSize);

    ctx.filter = `brightness(${bright}) contrast(${contr}) saturate(${sat})`;

    const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
    let drawW = boxSize * zoom;
    let drawH = boxSize * zoom;
    if (imgAspect > 1) {
      drawW = drawH * imgAspect;
    } else {
      drawH = drawW / Math.max(0.01, imgAspect);
    }

    const dx = (boxSize - drawW) / 2 + posX * boxSize;
    const dy = (boxSize - drawH) / 2 + posY * boxSize;
    ctx.drawImage(img, dx, dy, drawW, drawH);

    return canvas.toDataURL('image/png', 0.95);
  } catch {
    return rawDataUri;
  }
}

/**
 * Browser-only helper: renders the Visual QR SVG (with artwork transforms or center logo)
 * onto an offscreen canvas and returns a crisp PNG data URL at the requested scale (1x..8x).
 */
export async function renderVisualQrToPngDataUrlClient(params: {
  data: string;
  design?: Partial<QrDesignConfig> | null;
  eventLogoUrl?: string | null;
  size?: number;
  scale?: number;
}): Promise<string> {
  const { data, eventLogoUrl, size = 360, scale = 2 } = params;
  const design = normalizeQrDesign(params.design);

  if (!design.enabled) {
    return QRCode.toDataURL(data, {
      width: size,
      margin: 2,
      color: { dark: '#141923', light: '#F5F2E9' },
    });
  }

  let backgroundImageDataUri: string | null = null;
  let logoDataUri: string | null = null;

  if (design.backgroundImageUrl) {
    backgroundImageDataUri = await prepareArtworkDataUriClient(
      design.backgroundImageUrl,
      design,
      Math.min(1024, Math.max(360, Math.round(size * Math.min(scale, 3))))
    );
  } else {
    const logoUrl = resolveQrLogoUrl(design, eventLogoUrl);
    if (logoUrl) {
      logoDataUri = await fetchImageAsDataUrlClient(logoUrl, 1_000_000);
    }
  }

  const svg = buildVisualQrSvg({
    data,
    design,
    logoDataUri,
    backgroundImageDataUri,
    showSubjectOutline: false,
    size,
  });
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

    const safeScale = Math.min(8, Math.max(1, Math.round(scale)));
    const canvas = document.createElement('canvas');
    const baseW = img.naturalWidth || size;
    const baseH = img.naturalHeight || size;
    canvas.width = baseW * safeScale;
    canvas.height = baseH * safeScale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return svgUrl;

    ctx.scale(safeScale, safeScale);
    ctx.drawImage(img, 0, 0, baseW, baseH);
    return canvas.toDataURL('image/png', 1.0);
  } catch {
    return svgUrl;
  }
}
