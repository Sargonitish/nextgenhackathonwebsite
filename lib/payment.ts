import crypto from 'crypto';
export {
  type PaymentSettings,
  type PaymentStatus,
  getEffectivePaymentStatus,
  isTicketAllowed,
  computePaymentAmount,
  formatFeeLabel,
} from './paymentFormat';

export function getUploaderTag(googleId: string): string {
  return crypto.createHash('sha256').update(googleId).digest('hex').slice(0, 16);
}

export function buildPaymentPublicId(googleId: string): string {
  const tag = getUploaderTag(googleId);
  const rand = crypto.randomBytes(4).toString('hex');
  return `pay_${tag}_${Date.now()}_${rand}`;
}

export function isScreenshotOwnedByUser(
  publicId: string,
  googleId: string,
  eventSlug?: string
): boolean {
  if (!publicId || !googleId || typeof publicId !== 'string' || typeof googleId !== 'string') {
    return false;
  }
  if (
    publicId.includes('..') ||
    publicId.includes('\\') ||
    publicId.includes('%') ||
    /[\s?&#]/.test(publicId)
  ) {
    return false;
  }

  const parts = publicId.split('/');
  if (parts.length !== 4 || parts[0] !== 'hackathon' || parts[2] !== 'payments') {
    return false;
  }

  const slugSegment = parts[1];
  const leaf = parts[3];
  if (!slugSegment || !/^[a-zA-Z0-9_-]+$/.test(slugSegment)) {
    return false;
  }

  if (eventSlug) {
    const cleanSlug = eventSlug.replace(/[^a-zA-Z0-9_-]/g, '');
    if (!cleanSlug || slugSegment !== cleanSlug) {
      return false;
    }
  }

  const tag = getUploaderTag(googleId);
  const expectedPrefix = `pay_${tag}_`;
  if (!leaf.startsWith(expectedPrefix) || !/^[a-zA-Z0-9_-]+$/.test(leaf)) {
    return false;
  }

  return true;
}

export function normalizeUtr(raw: string): string | null {
  const clean = raw.trim().toUpperCase();
  if (!/^[A-Z0-9]{8,24}$/.test(clean)) return null;
  return clean;
}
