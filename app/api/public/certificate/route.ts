import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, certificates, events, teamMembers, teams } from '@/db';
import {
  allocateNextCertId,
  generateCertVerifyToken,
  isMemberEligibleForCertificate,
  normalizeCertConfig,
  normalizeEmail,
  signDownloadProof,
} from '@/lib/certificate';
import { GoogleTokenError } from '@/lib/googleAuth';
import { resolveVerifiedStudent } from '@/lib/betterAuth';
import { checkRateLimit } from '@/lib/rateLimit';
import { getSiteUrl } from '@/lib/siteUrl';

export const dynamic = 'force-dynamic';

function getClientIp(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

const lookupSchema = z.object({
  eventId: z.string().min(1),
  googleCredential: z.string().min(1).optional(),
  email: z.string().email().optional(),
  teamCode: z.string().trim().min(2).max(40).optional(),
});

export async function GET() {
  try {
    const allEvents = await db
      .select({
        id: events.id,
        name: events.name,
        slug: events.slug,
        isActive: events.isActive,
        certificate: events.certificate,
        createdAt: events.createdAt,
      })
      .from(events)
      .orderBy(desc(events.isActive), desc(events.createdAt));

    const enabledEvents = allEvents
      .map((ev) => {
        const cfg = normalizeCertConfig(ev.certificate);
        return {
          id: ev.id,
          name: ev.name,
          slug: ev.slug,
          isActive: ev.isActive,
          enabled: cfg.enabled && Boolean(cfg.templateUrl),
          eligibility: cfg.eligibility,
          issuerName: cfg.issuerName,
          issueDate: cfg.issueDate,
          publicNote: cfg.publicNote,
        };
      })
      .filter((ev) => ev.enabled);

    return NextResponse.json({ events: enabledEvents });
  } catch (error) {
    console.error('Public Certificate Events GET error:', error);
    return NextResponse.json({ error: 'Failed to load certificate events' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawBody = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const authHeader = request.headers.get('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const rawGoogleCredential =
      typeof rawBody.googleCredential === 'string' ? rawBody.googleCredential.trim() : '';
    const hasEmail = typeof rawBody.email === 'string' && rawBody.email.trim().length > 0;
    const hasTeamCode =
      typeof rawBody.teamCode === 'string' && rawBody.teamCode.trim().length > 0;

    let verifiedEmail = '';
    let requiredTeamCode: string | null = null;

    if (rawGoogleCredential || bearerToken || !(hasEmail && hasTeamCode)) {
      const googleUser = await resolveVerifiedStudent(
        rawGoogleCredential || bearerToken || null
      );
      if (!googleUser.emailVerified) {
        return NextResponse.json(
          { error: 'Google account email must be verified.' },
          { status: 403 }
        );
      }
      verifiedEmail = normalizeEmail(googleUser.email);
    }

    const parsed = lookupSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please select an event and provide valid credentials.' },
        { status: 400 }
      );
    }

    const { eventId } = parsed.data;
    if (!verifiedEmail) {
      if (!parsed.data.email || !parsed.data.teamCode) {
        return NextResponse.json(
          { error: 'Both registered Email and Team ID are required (or sign in with Google).' },
          { status: 400 }
        );
      }
      verifiedEmail = normalizeEmail(parsed.data.email);
      requiredTeamCode = parsed.data.teamCode.trim().toUpperCase();
    }

    const ip = getClientIp(request);
    const ipLimit = await checkRateLimit(`cert_lookup_ip:${ip}`, 25, 10 * 60 * 1000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many certificate lookup attempts. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    const targetLimit = await checkRateLimit(
      `cert_lookup_target:${eventId}:${verifiedEmail}`,
      12,
      10 * 60 * 1000
    );
    if (!targetLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many attempts for this email. Please try again later.' },
        { status: 429 }
      );
    }

    const eventRows = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
    const event = eventRows[0];
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const config = normalizeCertConfig(event.certificate);
    if (!config.enabled || !config.templateUrl) {
      return NextResponse.json(
        { error: 'Certificates are not yet enabled for this event.' },
        { status: 403 }
      );
    }

    const memberRows = await db
      .select()
      .from(teamMembers)
      .where(and(eq(teamMembers.eventId, eventId), eq(teamMembers.email, verifiedEmail)))
      .limit(1);
    const member = memberRows[0];
    if (!member) {
      return NextResponse.json(
        { error: 'No matching participant record found for this event.' },
        { status: 404 }
      );
    }

    const teamRows = await db
      .select()
      .from(teams)
      .where(eq(teams.id, member.teamRecordId))
      .limit(1);
    const team = teamRows[0];
    if (!team) {
      return NextResponse.json(
        { error: 'No matching team record found for this event.' },
        { status: 404 }
      );
    }

    if (requiredTeamCode && team.teamId.toUpperCase() !== requiredTeamCode) {
      return NextResponse.json(
        { error: 'No matching participant record found for this event.' },
        { status: 404 }
      );
    }

    if (!isMemberEligibleForCertificate(team, member, config.eligibility)) {
      return NextResponse.json(
        {
          error:
            config.eligibility === 'checked_in_members'
              ? 'Your participant record is not marked as checked-in for this event.'
              : config.eligibility === 'checked_in_teams'
                ? 'Your team is not marked as checked-in for this event.'
                : 'Your team payment/registration is not verified for this event.',
        },
        { status: 403 }
      );
    }

    let certRows = await db
      .select()
      .from(certificates)
      .where(
        and(
          eq(certificates.eventId, eventId),
          eq(certificates.teamRecordId, team.id),
          eq(certificates.memberEmail, verifiedEmail)
        )
      )
      .limit(1);

    let cert = certRows[0];
    if (!cert) {
      const certId = await allocateNextCertId(event.teamIdPrefix);
      const verifyToken = generateCertVerifyToken(eventId, certId, verifiedEmail);
      const issuedAt = config.issueDate?.trim()
        ? new Date(config.issueDate)
        : event.timer?.scheduledStart
          ? new Date(event.timer.scheduledStart)
          : new Date();

      const inserted = await db
        .insert(certificates)
        .values({
          certId,
          eventId,
          teamRecordId: team.id,
          teamCode: team.teamId,
          teamName: team.teamName,
          memberId: member.id,
          memberName: member.name.trim(),
          memberEmail: verifiedEmail,
          track: team.track,
          verifyToken,
          issuedAt: Number.isNaN(issuedAt.getTime()) ? new Date() : issuedAt,
          revoked: false,
        })
        .onConflictDoNothing({
          target: [certificates.eventId, certificates.teamRecordId, certificates.memberEmail],
        })
        .returning();

      if (inserted[0]) {
        cert = inserted[0];
      } else {
        certRows = await db
          .select()
          .from(certificates)
          .where(
            and(
              eq(certificates.eventId, eventId),
              eq(certificates.teamRecordId, team.id),
              eq(certificates.memberEmail, verifiedEmail)
            )
          )
          .limit(1);
        cert = certRows[0];
      }
    }

    if (!cert) {
      return NextResponse.json({ error: 'Unable to issue certificate' }, { status: 500 });
    }

    if (cert.revoked) {
      return NextResponse.json(
        {
          error:
            'This certificate has been revoked by the organizing committee. Please contact event staff.',
        },
        { status: 403 }
      );
    }

    const siteUrl = getSiteUrl().replace(/\/+$/, '');
    const verifyUrl = `${siteUrl}/verify/${encodeURIComponent(cert.certId)}?token=${encodeURIComponent(cert.verifyToken)}`;
    const downloadProof = signDownloadProof(cert.certId, cert.memberEmail);

    return NextResponse.json({
      certificate: {
        certId: cert.certId,
        memberName: cert.memberName,
        memberEmail: cert.memberEmail,
        teamCode: cert.teamCode,
        teamName: cert.teamName,
        track: cert.track,
        college: member.college,
        department: member.department,
        year: member.year,
        issuedAt: cert.issuedAt,
        downloadProof,
      },
      config,
      event: {
        id: event.id,
        name: event.name,
        slug: event.slug,
      },
      verifyUrl,
    });
  } catch (error: any) {
    if (error instanceof GoogleTokenError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (String(error?.message || '').includes('CERT_VERIFY_SECRET')) {
      return NextResponse.json(
        { error: 'Server missing CERT_VERIFY_SECRET environment variable.' },
        { status: 500 }
      );
    }
    console.error('Public Certificate Lookup POST error:', error);
    return NextResponse.json({ error: 'Certificate lookup failed' }, { status: 500 });
  }
}
