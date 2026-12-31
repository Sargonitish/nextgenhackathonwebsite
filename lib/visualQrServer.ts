import QRCode from 'qrcode';
import sharp from 'sharp';
import type { QrDesignConfig } from '@/db/schema';
import {
  buildVisualQrSvg,
  normalizeQrDesign,
  resolveQrLogoUrl,
} from './visualQr';

const MAX_LOGO_BYTES = 1_000_000; // 1 MB
const LOGO_FETCH_TIMEOUT_MS = 3_000;

function isSafeRemoteHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^169\.254\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function fetchLogoAsDataUri(logoUrl: string): Promise<string | null> {
  if (!isSafeRemoteHttpsUrl(logoUrl)) return null;
  try {
    const res = await fetch(logoUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(LOGO_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (
      !contentType.startsWith('image/png') &&
      !contentType.startsWith('image/jpeg') &&
      !contentType.startsWith('image/webp') &&
      !contentType.startsWith('image/gif')
    ) {
      return null;
    }
    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > MAX_LOGO_BYTES) {
      return null;
    }
    // Normalize/resize logo to 96x96 PNG so SVG embedding is fast and compact
    const normalizedPng = await sharp(Buffer.from(arrayBuf))
      .resize(96, 96, { fit: 'cover' })
      .png()
      .toBuffer();
    return `data:image/png;base64,${normalizedPng.toString('base64')}`;
  } catch {
    return null;
  }
}

/**
 * Server-side styled QR PNG generator for confirmation/bulk emails and email previews.
 * Always falls back to classic QRCode.toBuffer if anything fails so emails never break.
 */
export async function generateStyledQrPngBuffer(params: {
  data: string;
  design?: Partial<QrDesignConfig> | null;
  eventLogoUrl?: string | null;
  size?: number;
}): Promise<Buffer> {
  const { data, eventLogoUrl, size = 320 } = params;
  const design = normalizeQrDesign(params.design);

  if (!design.enabled) {
    return QRCode.toBuffer(data, {
      width: size,
      margin: 2,
      color: { dark: '#141923', light: '#F5F2E9' },
    });
  }

  try {
    const logoUrl = resolveQrLogoUrl(design, eventLogoUrl);
    const logoDataUri = logoUrl ? await fetchLogoAsDataUri(logoUrl) : null;
    const svg = buildVisualQrSvg({ data, design, logoDataUri, size });
    return await sharp(Buffer.from(svg, 'utf-8'))
      .png({ compressionLevel: 9 })
      .toBuffer();
  } catch (err) {
    console.error('[visualQrServer] Styled QR render failed, falling back to classic QR:', err);
    return QRCode.toBuffer(data, {
      width: size,
      margin: 2,
      color: { dark: '#141923', light: '#F5F2E9' },
    });
  }
}
