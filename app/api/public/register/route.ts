import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { and, count, eq, sql } from 'drizzle-orm';
import { db, getPoolDb, counters, teams, teamMembers } from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';
import { serializeTeamWithMembers } from '@/lib/dbHelpers';
import { teamRegistrationSchema } from '@/lib/validators';
import { checkRateLimit } from '@/lib/rateLimit';
import { GoogleTokenError } from '@/lib/googleAuth';
import { resolveVerifiedStudent } from '@/lib/betterAuth';
import { sendTeamTemplateEmail } from '@/lib/mailer';
import {
  computePaymentAmount,
  isScreenshotOwnedByUser,
  normalizeUtr,
} from '@/lib/payment';

export const dynamic = 'force-dynamic';

function mapDuplicateKeyError(error: any, teamName: string): string {
  const constraint = String(error?.constraint || error?.detail || error?.message || '');

  if (constraint.includes('team_name_lower')) {
    return `Team name "${teamName}" is already registered. Please pick a unique name.`;
  }
  if (constraint.includes('leader_google_id')) {
    return 'This Google account has already registered a team for this event.';
  }
  if (constraint.includes('team_members_event_email')) {
    return 'One or more team member emails are already registered in another team for this event.';
  }
  if (constraint.includes('leader_email')) {
    return 'This leader email has already registered a team for this event.';
  }
  if (constraint.includes('payment_ref')) {
    return 'This transaction ID (UTR) has already been used by another team.';
  }
  if (constraint.includes('team_id')) {
    return 'A concurrent registration collided on team ID. Please click submit again.';
  }
  return 'A team with these details is already registered for this event.';
}

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';

    const ipRateCheck = await checkRateLimit(`register:ip:${ip}`, 120, 10 * 60 * 1000);
    if (!ipRateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many registration requests from this network. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    const body = await request.json();

    if (body.honeypot) {
      return NextResponse.json({ error: 'Spam detected' }, { status: 400 });
    }

    const validation = teamRegistrationSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || 'Invalid form data' },
        { status: 400 }
      );
    }

    const {
      teamName,
      track,
      members,
      googleToken,
      googleAvatar,
      paymentRef,
      paymentScreenshotId,
    } = validation.data;

    let verifiedUser;
    try {
      verifiedUser = await resolveVerifiedStudent(googleToken);
    } catch (err: any) {
      if (err instanceof GoogleTokenError) {
        return NextResponse.json(
          { error: err.message, code: err.code },
          { status: err.status }
        );
      }
      return NextResponse.json(
        { error: 'Failed to verify Google authentication.', code: 'INVALID_TOKEN' },
        { status: 401 }
      );
    }

    const leaderEmail = members[0].email.toLowerCase().trim();
    if (verifiedUser.email !== leaderEmail) {
      return NextResponse.json(
        {
          error: `Team Leader email (${leaderEmail}) must match your signed-in Google account (${verifiedUser.email}).`,
        },
        { status: 400 }
      );
    }

    const googleRateCheck = await checkRateLimit(
      `register:google:${verifiedUser.googleId}`,
      15,
      10 * 60 * 1000
    );
    if (!googleRateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many registration attempts for this Google account. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    const event = await getActiveEvent({ bypassCache: true });
    if (!event) {
      return NextResponse.json(
        { error: 'No active hackathon edition currently accepting registrations.' },
        { status: 400 }
      );
    }

    if (!event.settings?.registrationOpen) {
      return NextResponse.json(
        { error: 'Registration is currently closed for this edition.' },
        { status: 403 }
      );
    }

    if (
      event.settings?.registrationDeadline &&
      new Date() > new Date(event.settings.registrationDeadline)
    ) {
      return NextResponse.json(
        { error: 'The registration deadline has passed.' },
        { status: 403 }
      );
    }

    const minSize = event.settings?.minTeamSize ?? 2;
    const maxSize = event.settings?.maxTeamSize ?? 4;
    if (members.length < minSize || members.length > maxSize) {
      return NextResponse.json(
        { error: `Team size must be between ${minSize} and ${maxSize} members.` },
        { status: 400 }
      );
    }

    const formattedMembers = members.map((m, index) => ({
      name: m.name.trim(),
      email: m.email.toLowerCase().trim(),
      phone: m.phone.trim(),
      college: m.college.trim(),
      department: m.department.trim(),
      year: String(m.year),
      registerNumber: (m.registerNumber || '').trim(),
      isLeader: index === 0,
      present: false,
      order: index,
    }));

    const paymentSettings = event.settings?.payment;
    const isPaid = Boolean(paymentSettings?.isPaid);
    let paymentStatus: 'free' | 'pending' = 'free';
    let paymentAmount = 0;
    let cleanPaymentRef: string | null = null;
    let cleanScreenshotId: string | null = null;

    if (isPaid) {
      const normalizedUtr = normalizeUtr(paymentRef || '');
      if (!normalizedUtr) {
        return NextResponse.json(
          { error: 'Valid UTR / Transaction ID (8-24 alphanumeric characters) is required for paid registration.' },
          { status: 400 }
        );
      }
      if (
        !paymentScreenshotId ||
        !isScreenshotOwnedByUser(paymentScreenshotId, verifiedUser.googleId, event.slug)
      ) {
        return NextResponse.json(
          { error: 'Please upload your own payment screenshot before submitting.' },
          { status: 403 }
        );
      }
      paymentStatus = 'pending';
      paymentAmount = computePaymentAmount(paymentSettings, formattedMembers.length);
      cleanPaymentRef = normalizedUtr;
      cleanScreenshotId = paymentScreenshotId;
    }

    const maxTeams = event.settings?.maxTeams;
    const prefix = event.teamIdPrefix || 'HACKX';
    const checkinToken = crypto.randomBytes(16).toString('hex');

    let createdTeam: ReturnType<typeof serializeTeamWithMembers>;
    try {
      const poolDb = getPoolDb();
      createdTeam = await poolDb.transaction(async (tx) => {
        if (typeof maxTeams === 'number' && maxTeams > 0) {
          const countRows = await tx
            .select({ value: count() })
            .from(teams)
            .where(eq(teams.eventId, event.id));
          if (Number(countRows[0]?.value ?? 0) >= maxTeams) {
            throw new Error('CAP_REACHED');
          }
        }

        const matchedTrack = (event.tracks || []).find(
          (t) => t.title.trim().toLowerCase() === track.trim().toLowerCase()
        );
        if (
          matchedTrack &&
          typeof matchedTrack.maxTeams === 'number' &&
          matchedTrack.maxTeams > 0
        ) {
          const trackCountRows = await tx
            .select({ value: count() })
            .from(teams)
            .where(
              and(
                eq(teams.eventId, event.id),
                eq(teams.track, track.trim())
              )
            );
          if (Number(trackCountRows[0]?.value ?? 0) >= matchedTrack.maxTeams) {
            throw new Error('TRACK_CAP_REACHED');
          }
        }

        const seqRows = await tx
          .insert(counters)
          .values({ id: `team:${event.id}`, seq: 1 })
          .onConflictDoUpdate({
            target: counters.id,
            set: { seq: sql`${counters.seq} + 1` },
          })
          .returning({ seq: counters.seq });

        const seq = seqRows[0]?.seq ?? 1;
        const teamId = `${prefix}-${String(seq).padStart(4, '0')}`;

        const insertedTeams = await tx
          .insert(teams)
          .values({
            eventId: event.id,
            teamId,
            teamName: teamName.trim(),
            teamNameLower: teamName.toLowerCase().trim(),
            track: track.trim(),
            leaderEmail,
            leaderGoogleId: verifiedUser.googleId,
            isGoogleVerified: true,
            googleAvatar: verifiedUser.avatar || googleAvatar || null,
            checkinToken,
            checkedIn: false,
            checkedInAt: null,
            checkedInBy: null,
            paymentStatus,
            paymentAmount,
            paymentRef: cleanPaymentRef,
            paymentScreenshotId: cleanScreenshotId,
          })
          .returning();

        const insertedTeam = insertedTeams[0];
        const insertedMembers = await tx
          .insert(teamMembers)
          .values(
            formattedMembers.map((m) => ({
              eventId: event.id,
              teamRecordId: insertedTeam.id,
              name: m.name,
              email: m.email,
              phone: m.phone,
              college: m.college,
              department: m.department,
              year: m.year,
              registerNumber: m.registerNumber,
              isLeader: m.isLeader,
              present: m.present,
              order: m.order,
            }))
          )
          .returning();

        return serializeTeamWithMembers(insertedTeam, insertedMembers);
      });
    } catch (insertError: any) {
      if (insertError?.message === 'CAP_REACHED') {
        return NextResponse.json(
          { error: 'Maximum team capacity has been reached for this hackathon.' },
          { status: 403 }
        );
      }
      if (insertError?.message === 'TRACK_CAP_REACHED') {
        return NextResponse.json(
          { error: `The "${track.trim()}" track has reached its team capacity. Please select another track.` },
          { status: 403 }
        );
      }
      if (insertError?.code === '23505') {
        return NextResponse.json(
          { error: mapDuplicateKeyError(insertError, teamName) },
          { status: 409 }
        );
      }
      throw insertError;
    }

    if (
      paymentStatus === 'free' &&
      event.emailSettings?.enabled &&
      event.emailSettings?.confirmationMode === 'auto'
    ) {
      try {
        const emailRes = await Promise.race([
          sendTeamTemplateEmail({
            event,
            team: createdTeam,
            templateKey: 'confirmation',
            triggeredBy: { type: 'auto', id: 'system', name: 'Auto Confirmation' },
          }),
          new Promise<{ ok: false; error: string }>((resolve) =>
            setTimeout(() => resolve({ ok: false, error: 'Email send timed out (8s)' }), 8000)
          ),
        ]);

        await db
          .update(teams)
          .set(
            emailRes.ok
              ? {
                  emailStatus: 'sent',
                  emailSentAt: new Date(),
                  emailLastError: null,
                  emailSendCount: sql`${teams.emailSendCount} + 1`,
                }
              : {
                  emailStatus: 'failed',
                  emailLastError: emailRes.error || 'Failed to send confirmation email',
                }
          )
          .where(eq(teams.id, createdTeam.id))
          .catch(() => {});
      } catch {}
    }

    if (paymentStatus === 'pending') {
      return NextResponse.json({
        success: true,
        teamId: createdTeam.teamId,
        teamName: createdTeam.teamName,
        paymentStatus: 'pending',
        paymentAmount,
      });
    }

    return NextResponse.json({
      success: true,
      teamId: createdTeam.teamId,
      paymentStatus: 'free',
      token: checkinToken,
    });
  } catch (error) {
    console.error('Registration error:', error);
    return NextResponse.json(
      { error: 'An unexpected error occurred during registration' },
      { status: 500 }
    );
  }
}
