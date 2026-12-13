import crypto from 'crypto';

export interface PaymentSettings {
  isPaid?: boolean;
  amount?: number;
  feeMode?: 'per_team' | 'per_member';
  upiId?: string;
  upiQrUrl?: string;
  instructions?: string;
}

export type PaymentStatus = 'free' | 'pending' | 'verified' | 'rejected';

export function getEffectivePaymentStatus(team: {
  paymentStatus?: string | null;
}): PaymentStatus {
  const s = team?.paymentStatus;
  if (s === 'pending' || s === 'verified' || s === 'rejected' || s === 'free') {
    return s;
  }
  return 'free';
}

export function isTicketAllowed(team: { paymentStatus?: string | null }): boolean {
  const status = getEffectivePaymentStatus(team);
  return status === 'free' || status === 'verified';
}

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
  if (!publicId || !googleId) return false;
  const tag = getUploaderTag(googleId);
  const expectedPrefix = `pay_${tag}_`;
  const parts = publicId.split('/');
  const leaf = parts[parts.length - 1] || '';
  if (!leaf.startsWith(expectedPrefix)) return false;
  if (eventSlug) {
    const cleanSlug = eventSlug.replace(/[^a-zA-Z0-9_-]/g, '');
    if (!publicId.startsWith(`hackathon/${cleanSlug}/payments/`)) return false;
  }
  return true;
}

export function normalizeUtr(raw: string): string | null {
  const clean = raw.trim().toUpperCase();
  if (!/^[A-Z0-9]{8,24}$/.test(clean)) return null;
  return clean;
}

export function computePaymentAmount(
  payment: PaymentSettings | undefined | null,
  memberCount: number
): number {
  if (!payment?.isPaid) return 0;
  const unit = Math.max(0, Number(payment.amount) || 0);
  if (payment.feeMode === 'per_member') {
    return unit * Math.max(1, memberCount);
  }
  return unit;
}

export function formatFeeLabel(payment: PaymentSettings | undefined | null): string {
  if (!payment?.isPaid || !payment.amount || payment.amount <= 0) {
    return 'Free Entry';
  }
  return payment.feeMode === 'per_member'
    ? `₹${payment.amount} / member`
    : `₹${payment.amount} / team`;
}
