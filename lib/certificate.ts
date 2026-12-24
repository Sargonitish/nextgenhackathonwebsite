import crypto from 'crypto';
import type { CertificateOverlayField, EventCertificateConfig } from '@/db/schema';
import { nextSequence } from './dbHelpers';

export const DEFAULT_EXTRA_CERTIFICATE_FIELDS: CertificateOverlayField[] = [
  { key: 'college', label: 'College Name', enabled: false, x: 50, y: 58, fontSize: 30, fontColor: '#111827', maxWidthPercent: 80, prefix: '' },
  { key: 'teamName', label: 'Team Name', enabled: false, x: 50, y: 63, fontSize: 28, fontColor: '#111827', maxWidthPercent: 70, prefix: '' },
  { key: 'track', label: 'Track', enabled: false, x: 50, y: 68, fontSize: 26, fontColor: '#111827', maxWidthPercent: 70, prefix: '' },
  { key: 'department', label: 'Department', enabled: false, x: 50, y: 73, fontSize: 24, fontColor: '#111827', maxWidthPercent: 70, prefix: '' },
  { key: 'year', label: 'Year', enabled: false, x: 50, y: 78, fontSize: 24, fontColor: '#111827', maxWidthPercent: 50, prefix: '' },
  { key: 'certId', label: 'Certificate ID', enabled: false, x: 18, y: 88, fontSize: 20, fontColor: '#111827', maxWidthPercent: 40, prefix: '' },
  { key: 'teamCode', label: 'Team ID', enabled: false, x: 18, y: 84, fontSize: 20, fontColor: '#111827', maxWidthPercent: 40, prefix: '' },
];

export const DEFAULT_CERTIFICATE_CONFIG: EventCertificateConfig = {
  enabled: false,
  templateUrl: '',
  nameX: 50,
  nameY: 52,
  maxWidthPercent: 80,
  fontSize: 56,
  fontColor: '#111827',
  fontFamily: 'Space Grotesk',
  verifyEnabled: true,
  qrX: 86,
  qrY: 82,
  qrSize: 11,
  eligibility: 'checked_in_members',
  issuerName: 'HackX 2026 Organizing Committee',
  issueDate: '',
  publicNote: '',
  extraFields: DEFAULT_EXTRA_CERTIFICATE_FIELDS,
};

export function normalizeCertConfig(
  raw?: Partial<EventCertificateConfig> | null
): EventCertificateConfig {
  const existingMap = new Map(
    (raw?.extraFields || []).map((f) => [f.key, f])
  );
  const mergedFields: CertificateOverlayField[] = DEFAULT_EXTRA_CERTIFICATE_FIELDS.map(
    (def) => ({
      ...def,
      ...(existingMap.get(def.key) || {}),
    })
  );

  return {
    ...DEFAULT_CERTIFICATE_CONFIG,
    ...(raw || {}),
    extraFields: mergedFields,
  };
}

export function getCertVerifySecret(): string {
  const configured = process.env.CERT_VERIFY_SECRET?.trim();
  if (configured) return configured;

  if (process.env.NODE_ENV === 'production') {
    throw new Error('FATAL: CERT_VERIFY_SECRET environment variable is missing in production.');
  }

  return 'dev-only-cert-verify-secret-minimum-32-chars';
}

export function normalizeEmail(email: string): string {
  return (email || '').trim().toLowerCase();
}

/**
 * Generates a 32-hex-char (128-bit) HMAC-SHA256 verification token scoped to (eventId, certId, email).
 */
export function generateCertVerifyToken(
  eventId: string,
  certId: string,
  email: string
): string {
  const secret = getCertVerifySecret();
  const payload = `${String(eventId)}:${String(certId).trim().toUpperCase()}:${normalizeEmail(email)}`;
  return crypto.createHmac('sha256', secret).update(payload).digest('hex').slice(0, 32);
}

/**
 * Constant-time token comparison guarded against Buffer length mismatch RangeErrors.
 */
export function verifyCertToken(
  eventId: string,
  certId: string,
  email: string,
  token: string | null | undefined
): boolean {
  if (!token) return false;
  const candidate = String(token).trim().toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(candidate)) {
    return false;
  }

  let expected: string;
  try {
    expected = generateCertVerifyToken(eventId, certId, email);
  } catch {
    return false;
  }

  const expectedBuf = Buffer.from(expected, 'utf8');
  const candidateBuf = Buffer.from(candidate, 'utf8');
  if (expectedBuf.length !== candidateBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, candidateBuf);
}

/**
 * Constant-time comparison against the 32-hex-char verifyToken persisted on the certificate row.
 */
export function verifyStoredCertToken(
  storedToken: string | null | undefined,
  candidateToken: string | null | undefined
): boolean {
  if (!storedToken || !candidateToken) return false;
  const expected = String(storedToken).trim().toLowerCase();
  const candidate = String(candidateToken).trim().toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(expected) || !/^[0-9a-f]{32}$/.test(candidate)) {
    return false;
  }
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(candidate, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Short-lived (2-hour) download proof issued by POST /api/public/certificate
 * so public QR verify tokens cannot be replayed on POST /api/public/certificate/download.
 */
export function signDownloadProof(certId: string, email: string): string {
  const secret = getCertVerifySecret();
  const expiresAt = Math.floor(Date.now() / 1000) + 7200;
  const payload = `dl:${certId.trim().toUpperCase()}:${normalizeEmail(email)}:${expiresAt}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex').slice(0, 32);
  return `${expiresAt}.${sig}`;
}

export function verifyDownloadProof(
  certId: string,
  email: string,
  proof: string | null | undefined
): boolean {
  if (!proof || typeof proof !== 'string') return false;
  const parts = proof.split('.');
  if (parts.length !== 2) return false;
  const [expStr, sigRaw] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const sig = sigRaw.trim().toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(sig)) return false;

  try {
    const secret = getCertVerifySecret();
    const payload = `dl:${certId.trim().toUpperCase()}:${normalizeEmail(email)}:${exp}`;
    const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex').slice(0, 32);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(sig, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function allocateNextCertId(prefix: string): Promise<string> {
  const cleanPrefix = (prefix || 'HACKX').replace(/[^A-Z0-9]/gi, '').toUpperCase() || 'HACKX';
  const seq = await nextSequence(`cert_${cleanPrefix}`);
  return `${cleanPrefix}-CERT-${String(seq).padStart(6, '0')}`;
}

export function isMemberEligibleForCertificate(
  team: { checkedIn: boolean; paymentStatus?: string | null },
  member: { present: boolean },
  eligibility: EventCertificateConfig['eligibility']
): boolean {
  const paymentOk = !team.paymentStatus || team.paymentStatus === 'free' || team.paymentStatus === 'verified';
  if (!paymentOk) return false;

  if (eligibility === 'verified_teams') return true;
  if (eligibility === 'checked_in_teams') return Boolean(team.checkedIn);
  return Boolean(team.checkedIn && member.present);
}

export function sanitizeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const neutralized = /^[\s\r\n]*[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}
