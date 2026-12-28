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

export function computePaymentAmount(
  payment: PaymentSettings | undefined | null,
  memberCount: number
): number {
  if (!payment?.isPaid) return 0;
  const unit = Math.max(0, Number(payment.amount) || 0);
  if (payment.feeMode === 'per_member') {
    return Math.round(unit * Math.max(1, memberCount));
  }
  return Math.round(unit);
}

export function formatFeeLabel(payment: PaymentSettings | undefined | null): string {
  if (!payment?.isPaid || !payment.amount || payment.amount <= 0) {
    return 'Free Entry';
  }
  return payment.feeMode === 'per_member'
    ? `₹${payment.amount} / member`
    : `₹${payment.amount} / team`;
}
