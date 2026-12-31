import QRCode from 'qrcode';
import sharp from 'sharp';
import type { QrDesignConfig } from '@/db/schema';
import {
  buildVisualQrSvg,
  normalizeQrDesign,
  resolveQrLogoUrl,
} from './visualQr';

const MAX_LOGO_BYTES = 1_000_000; // 1 MB
const MAX_ARTWORK_BYTES = 3_000_000; // 3 MB
const REMOTE_FETCH_TIMEOUT_MS = 3_000;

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

async function fetchSafeRemoteImageBuffer(
  url: string,
  maxBytes: number
): Promise<Buffer | null> {
  if (!isSafeRemoteHttpsUrl(url)) return null;
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(REMOTE_FETCH_TIMEOUT_MS),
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
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > maxBytes) {
      return null;
    }
    return Buffer.from(arrayBuf);
  } catch {
    return null;
  }
}

async function fetchLogoAsDataUri(logoUrl: string): Promise<string | null> {
  const buf = await fetchSafeRemoteImageBuffer(logoUrl, MAX_LOGO_BYTES);
  if (!buf) return null;
  try {
    const normalizedPng = await sharp(buf)
      .resize(96, 96, { fit: 'cover' })
      .png()
      .toBuffer();
    return `data:image/png;base64,${normalizedPng.toString('base64')}`;
  } catch {
    return null;
  }
}

/**
 * Fetches and pre-processes the full-canvas custom artwork on the server using sharp
 * so zoom, pan (Position X/Y), brightness, contrast, and saturation match the browser studio.
 */
async function prepareArtworkDataUriServer(
  artworkUrl: string,
  design: QrDesignConfig,
  boxSize: number
): Promise<string | null> {
  const buf = await fetchSafeRemoteImageBuffer(artworkUrl, MAX_ARTWORK_BYTES);
  if (!buf) return null;

  try {
    const zoom = Math.min(2.5, Math.max(0.5, design.imageZoom ?? 1));
    const posX = Math.min(50, Math.max(-50, design.imagePosX ?? 0)) / 100;
    const posY = Math.min(50, Math.max(-50, design.imagePosY ?? 0)) / 100;
    const brightness = Math.min(1.5, Math.max(0.5, design.imageBrightness ?? 1));
    const contrast = Math.min(1.5, Math.max(0.5, design.imageContrast ?? 1));
    const saturation = Math.min(2, Math.max(0, design.imageSaturation ?? 1));

    const targetW = Math.max(64, Math.round(boxSize * zoom));
    const targetH = Math.max(64, Math.round(boxSize * zoom));

    let pipeline = sharp(buf)
      .resize(targetW, targetH, { fit: 'cover', position: 'centre' })
      .modulate({ brightness, saturation });

    if (Math.abs(contrast - 1) > 0.01) {
      pipeline = pipeline.linear(contrast, -(128 * contrast) + 128);
    }

    const resizedBuf = await pipeline.png().toBuffer();

    // Composite onto a boxSize x boxSize canvas at the requested pan offset
    const left = Math.round((boxSize - targetW) / 2 + posX * boxSize);
    const top = Math.round((boxSize - targetH) / 2 + posY * boxSize);

    let finalBuf: Buffer;
    if (targetW >= boxSize && targetH >= boxSize) {
      const extractLeft = Math.min(targetW - boxSize, Math.max(0, -left));
      const extractTop = Math.min(targetH - boxSize, Math.max(0, -top));
      finalBuf = await sharp(resizedBuf)
        .extract({ left: extractLeft, top: extractTop, width: boxSize, height: boxSize })
        .png()
        .toBuffer();
    } else {
      finalBuf = await sharp({
        create: {
          width: boxSize,
          height: boxSize,
          channels: 4,
          background: design.bgColor || '#FFFFFF',
        },
      })
        .composite([{ input: resizedBuf, left: Math.max(0, left), top: Math.max(0, top) }])
        .png()
        .toBuffer();
    }

    return `data:image/png;base64,${finalBuf.toString('base64')}`;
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
    let backgroundImageDataUri: string | null = null;
    let logoDataUri: string | null = null;

    if (design.backgroundImageUrl) {
      backgroundImageDataUri = await prepareArtworkDataUriServer(
        design.backgroundImageUrl,
        design,
        size
      );
    } else {
      const logoUrl = resolveQrLogoUrl(design, eventLogoUrl);
      logoDataUri = logoUrl ? await fetchLogoAsDataUri(logoUrl) : null;
    }

    const svg = buildVisualQrSvg({
      data,
      design,
      logoDataUri,
      backgroundImageDataUri,
      showSubjectOutline: false,
      size,
    });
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
