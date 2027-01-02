import Link from 'next/link';
import { headers } from 'next/headers';
import { eq } from 'drizzle-orm';
import { CheckCircle2, ShieldAlert, ShieldX, ArrowLeft } from 'lucide-react';
import { db, certificates, events } from '@/db';
import { normalizeCertConfig, verifyCertToken, verifyStoredCertToken } from '@/lib/certificate';
import { checkRateLimit } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Verify Certificate',
  robots: { index: false },
};

export default async function VerifyCertificatePage({
  params,
  searchParams,
}: {
  params: Promise<{ certId: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const hdrs = await headers();
  const resolvedParams = await params;
  const resolvedSearchParams = await searchParams;
  const ip = hdrs.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  let rateAllowed = true;
  try {
    const rate = await checkRateLimit(`cert_verify_ip:${ip}`, 60, 10 * 60 * 1000);
    rateAllowed = rate.allowed;
  } catch {
    rateAllowed = true;
  }

  const certId = (() => {
    try {
      return decodeURIComponent(resolvedParams.certId || '').trim().toUpperCase();
    } catch {
      return '';
    }
  })();
  const token =
    typeof resolvedSearchParams?.token === 'string'
      ? resolvedSearchParams.token.trim().toLowerCase()
      : '';
  const hasValidTokenFormat = /^[0-9a-f]{32}$/.test(token);

  let status: 'verified' | 'revoked' | 'invalid' | 'rate_limited' = 'invalid';
  let record: {
    memberName: string;
    teamName: string;
    track: string;
    eventName: string;
    issuerName: string;
    issuedAt: string;
    revokeReason: string | null;
  } | null = null;

  if (!rateAllowed) {
    status = 'rate_limited';
  } else if (certId && hasValidTokenFormat) {
    try {
      const rows = await db
        .select({
          cert: certificates,
          eventName: events.name,
          eventCert: events.certificate,
        })
        .from(certificates)
        .innerJoin(events, eq(certificates.eventId, events.id))
        .where(eq(certificates.certId, certId))
        .limit(1);

      const row = rows[0];
      if (
        row &&
        (verifyStoredCertToken(row.cert.verifyToken, token) ||
          verifyCertToken(row.cert.eventId, row.cert.certId, row.cert.memberEmail, token))
      ) {
        const cfg = normalizeCertConfig(row.eventCert);
        status = row.cert.revoked ? 'revoked' : 'verified';
        record = {
          memberName: row.cert.memberName,
          teamName: row.cert.teamName,
          track: row.cert.track,
          eventName: row.eventName,
          issuerName: cfg.issuerName || `${row.eventName} Organizing Committee`,
          issuedAt: new Date(row.cert.issuedAt).toLocaleDateString('en-IN', {
            dateStyle: 'long',
            timeZone: 'Asia/Kolkata',
          }),
          revokeReason: row.cert.revokeReason,
        };
      }
    } catch (err) {
      console.error('Verify page lookup error:', err);
      status = 'invalid';
    }
  }

  return (
    <main className="min-h-screen bg-navy text-offwhite font-inter flex flex-col justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-xl space-y-6">
        <Link
          href="/certificate"
          className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-muted hover:text-signal"
        >
          <ArrowLeft className="w-4 h-4" />
          Certificate Portal
        </Link>

        {status === 'verified' && record ? (
          <div className="border border-emerald-500/40 bg-[#12141C] p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-3 pb-4 border-b border-rule">
              <div className="w-10 h-10 bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <div className="font-mono text-xs uppercase tracking-widest text-emerald-400">
                  VERIFIED CREDENTIAL
                </div>
                <h1 className="font-grotesk text-2xl font-bold text-offwhite">
                  {record.memberName}
                </h1>
              </div>
            </div>

            <dl className="divide-y divide-rule text-sm">
              <div className="py-3 flex justify-between gap-4">
                <dt className="font-mono text-xs uppercase text-muted">Event</dt>
                <dd className="font-medium text-right text-offwhite">{record.eventName}</dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="font-mono text-xs uppercase text-muted">Team</dt>
                <dd className="font-medium text-right text-offwhite">{record.teamName}</dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="font-mono text-xs uppercase text-muted">Track</dt>
                <dd className="font-medium text-right text-offwhite">{record.track}</dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="font-mono text-xs uppercase text-muted">Issued Date</dt>
                <dd className="font-mono text-right text-offwhite">{record.issuedAt}</dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="font-mono text-xs uppercase text-muted">Issuer</dt>
                <dd className="text-right text-offwhite">{record.issuerName}</dd>
              </div>
            </dl>
          </div>
        ) : status === 'revoked' && record ? (
          <div className="border border-amber-500/40 bg-[#12141C] p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-3">
              <ShieldAlert className="w-7 h-7 text-amber-400" />
              <div>
                <div className="font-mono text-xs uppercase tracking-widest text-amber-400">
                  REVOKED CREDENTIAL
                </div>
                <h1 className="font-grotesk text-xl font-bold text-offwhite">
                  This Certificate Is No Longer Valid
                </h1>
              </div>
            </div>
            <p className="text-sm text-muted">
              Issued to <strong className="text-offwhite">{record.memberName}</strong> for{' '}
              {record.eventName}, and subsequently revoked by the organizing committee.
            </p>
          </div>
        ) : status === 'rate_limited' ? (
          <div className="border border-rule bg-[#12141C] p-6 sm:p-8 space-y-3">
            <h1 className="font-grotesk text-xl font-bold text-offwhite">
              Too Many Verification Requests
            </h1>
            <p className="text-sm text-muted">
              Please wait a few minutes before verifying another certificate.
            </p>
          </div>
        ) : (
          <div className="border border-red-500/40 bg-[#12141C] p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-3">
              <ShieldX className="w-7 h-7 text-red-400" />
              <div>
                <div className="font-mono text-xs uppercase tracking-widest text-red-400">
                  INVALID CREDENTIAL
                </div>
                <h1 className="font-grotesk text-xl font-bold text-offwhite">
                  Certificate Could Not Be Verified
                </h1>
              </div>
            </div>
            <p className="text-sm text-muted">
              The verification link is missing, malformed, or does not match a valid issued
              certificate.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
