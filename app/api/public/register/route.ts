import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { and, count, eq, inArray, or, sql } from 'drizzle-orm';
import { db, getPoolDb, counters, teams, teamMembers, waitlistEntries } from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';
import { serializeTeamWithMembers, unwrapPgError } from '@/lib/dbHelpers';
import { teamRegistrationSchema } from '@/lib/validators';
import { checkRateLimit } from '@/lib/rateLimit';
import { getTrustedClientIp } from '@/lib/requestIp';
import { GoogleTokenError } from '@/lib/googleAuth';
import { resolveVerifiedStudent } from '@/lib/betterAuth';
import { sendTeamTemplateEmail } from '@/lib/mailer';
import { runInBackground } from '@/lib/background';
import { scheduleRegistrationBackup } from '@/lib/googleFormBackup';
import { dispatchOpsWebhookInBackground } from '@/lib/opsWebhook';
import { recordMetric } from '@/lib/metrics';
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
  const startedAt = performance.now();
  try {
    const body = await request.json().catch(() => null);
    const authHeader = request.headers.get('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const bodyGoogleToken =
      body && typeof body === 'object' && typeof (body as any).googleToken === 'string'
        ? (body as any).googleToken.trim()
        : '';

    let verifiedUser;
    try {
      verifiedUser = await resolveVerifiedStudent(bodyGoogleToken || bearerToken || null);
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

    if (!verifiedUser.emailVerified) {
      return NextResponse.json(
        { error: 'Your Google account email is not verified.' },
        { status: 403 }
      );
    }

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }

    if ((body as any).honeypot) {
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
      googleAvatar,
      paymentRef,
      paymentScreenshotId,
    } = validation.data;

    const leaderEmail = members[0].email.toLowerCase().trim();
    if (verifiedUser.email !== leaderEmail) {
      return NextResponse.json(
        {
          error: `Team Leader email (${leaderEmail}) must match your signed-in Google account (${verifiedUser.email}).`,
        },
        { status: 400 }
      );
    }

    const ip = getTrustedClientIp(request);
    const ipRateCheck = await checkRateLimit(`register:ip:${ip}`, 120, 10 * 60 * 1000);
    if (!ipRateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many registration requests from this network. Please wait a few minutes.' },
        { status: 429 }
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

    const configuredTracks = Array.isArray(event.tracks) ? event.tracks : [];
    const trimmedTrack = track.trim();
    const matchedTrack = configuredTracks.find(
      (t) => t.title.trim().toLowerCase() === trimmedTrack.toLowerCase()
    );
    if (configuredTracks.length > 0 && !matchedTrack) {
      return NextResponse.json(
        { error: 'Selected track is not valid for this edition.' },
        { status: 400 }
      );
    }
    const canonicalTrack = matchedTrack ? matchedTrack.title : trimmedTrack;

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
    const rawWaitlistInvite =
      typeof (body as any).waitlistInvite === 'string'
        ? String((body as any).waitlistInvite).trim()
        : '';
    const waitlistInviteHash = rawWaitlistInvite
      ? crypto.createHash('sha256').update(rawWaitlistInvite).digest('hex')
      : null;

    let createdTeam: ReturnType<typeof serializeTeamWithMembers>;
    try {
      const poolDb = getPoolDb();
      createdTeam = await poolDb.transaction(async (tx) => {
        // Lock the active event row to serialize capacity, UTR, leader uniqueness, and sequence checks
        await tx.execute(sql`SELECT id FROM events WHERE id = ${event.id} FOR UPDATE`);

        let validWaitlistEntryId: string | null = null;
        if (waitlistInviteHash) {
          const [wl] = await tx
            .select({
              id: waitlistEntries.id,
              leaderEmail: waitlistEntries.leaderEmail,
              status: waitlistEntries.status,
              inviteExpiresAt: waitlistEntries.inviteExpiresAt,
            })
            .from(waitlistEntries)
            .where(
              and(
                eq(waitlistEntries.eventId, event.id),
                eq(waitlistEntries.inviteTokenHash, waitlistInviteHash)
              )
            )
            .limit(1);

          if (
            wl &&
            wl.status === 'invited' &&
            wl.leaderEmail.toLowerCase().trim() === leaderEmail &&
            (!wl.inviteExpiresAt || wl.inviteExpiresAt > new Date())
          ) {
            validWaitlistEntryId = wl.id;
          }
        }

        const existingLeaderRows = await tx
          .select({ id: teams.id })
          .from(teams)
          .where(
            and(
              eq(teams.eventId, event.id),
              or(
                eq(teams.leaderGoogleId, verifiedUser.googleId),
                eq(teams.leaderEmail, leaderEmail)
              )
            )
          )
          .limit(1);
        if (existingLeaderRows.length > 0) {
          throw new Error('LEADER_EXISTS');
        }

        const existingTeamNameRows = await tx
          .select({ id: teams.id })
          .from(teams)
          .where(
            and(
              eq(teams.eventId, event.id),
              eq(teams.teamNameLower, teamName.toLowerCase().trim())
            )
          )
          .limit(1);
        if (existingTeamNameRows.length > 0) {
          throw new Error('TEAM_NAME_EXISTS');
        }

        const memberEmails = formattedMembers.map((m) => m.email);
        if (memberEmails.length > 0) {
          const existingMemberRows = await tx
            .select({ email: teamMembers.email })
            .from(teamMembers)
            .where(
              and(
                eq(teamMembers.eventId, event.id),
                inArray(teamMembers.email, memberEmails)
              )
            )
            .limit(1);
          if (existingMemberRows.length > 0) {
            throw new Error(`MEMBER_EMAIL_EXISTS:${existingMemberRows[0].email}`);
          }
        }

        if (cleanPaymentRef) {
          const existingUtrRows = await tx
            .select({ id: teams.id })
            .from(teams)
            .where(
              and(
                eq(teams.eventId, event.id),
                eq(teams.paymentRef, cleanPaymentRef)
              )
            )
            .limit(1);
          if (existingUtrRows.length > 0) {
            throw new Error('DUPLICATE_UTR');
          }
        }

        if (typeof maxTeams === 'number' && maxTeams > 0 && !validWaitlistEntryId) {
          const countRows = await tx
            .select({ value: count() })
            .from(teams)
            .where(eq(teams.eventId, event.id));
          if (Number(countRows[0]?.value ?? 0) >= maxTeams) {
            throw new Error('CAP_REACHED');
          }
        }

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
                sql`lower(trim(${teams.track})) = ${canonicalTrack.trim().toLowerCase()}`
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
            track: canonicalTrack,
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

        if (validWaitlistEntryId) {
          await tx
            .update(waitlistEntries)
            .set({ status: 'converted', updatedAt: new Date() })
            .where(eq(waitlistEntries.id, validWaitlistEntryId));
        }

        return serializeTeamWithMembers(insertedTeam, insertedMembers);
      });
    } catch (insertError: any) {
      if (insertError?.message === 'LEADER_EXISTS') {
        return NextResponse.json(
          { error: 'This Google account or leader email has already registered a team for this event.' },
          { status: 409 }
        );
      }
      if (insertError?.message === 'TEAM_NAME_EXISTS') {
        return NextResponse.json(
          { error: `Team name "${teamName.trim()}" is already registered. Please pick a unique name.` },
          { status: 409 }
        );
      }
      if (typeof insertError?.message === 'string' && insertError.message.startsWith('MEMBER_EMAIL_EXISTS:')) {
        const dupEmail = insertError.message.slice('MEMBER_EMAIL_EXISTS:'.length);
        return NextResponse.json(
          { error: `Member email ${dupEmail} is already registered in another team for this event.` },
          { status: 409 }
        );
      }
      if (insertError?.message === 'DUPLICATE_UTR') {
        return NextResponse.json(
          { error: 'This transaction ID (UTR) has already been used by another team.' },
          { status: 409 }
        );
      }
      if (insertError?.message === 'CAP_REACHED') {
        return NextResponse.json(
          { error: 'Maximum team capacity has been reached for this hackathon.' },
          { status: 403 }
        );
      }
      if (insertError?.message === 'TRACK_CAP_REACHED') {
        return NextResponse.json(
          { error: `The "${canonicalTrack}" track has reached its team capacity. Please select another track.` },
          { status: 403 }
        );
      }
      const pgErr = unwrapPgError(insertError);
      if (pgErr?.code === '23505') {
        return NextResponse.json(
          { error: mapDuplicateKeyError(pgErr, teamName) },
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
      await db
        .update(teams)
        .set({ emailStatus: 'queued', emailLastError: null, updatedAt: new Date() })
        .where(eq(teams.id, createdTeam.id))
        .catch(() => {});

      runInBackground(`auto-confirm-email:${createdTeam.teamId}`, async () => {
        try {
          const emailRes = await sendTeamTemplateEmail({
            event,
            team: createdTeam,
            templateKey: 'confirmation',
            triggeredBy: { type: 'auto', id: 'system', name: 'Auto Confirmation' },
          });

          await db
            .update(teams)
            .set(
              emailRes.ok
                ? {
                    emailStatus: 'sent',
                    emailSentAt: new Date(),
                    emailLastError: null,
                    emailSendCount: sql`${teams.emailSendCount} + 1`,
                    updatedAt: new Date(),
                  }
                : {
                    emailStatus: 'failed',
                    emailLastError: emailRes.error || 'Failed to send confirmation email',
                    updatedAt: new Date(),
                  }
            )
            .where(eq(teams.id, createdTeam.id));
        } catch (emailErr) {
          const errMsg =
            emailErr instanceof Error ? emailErr.message : 'Failed to send confirmation email';
          await db
            .update(teams)
            .set({
              emailStatus: 'failed',
              emailLastError: errMsg,
              updatedAt: new Date(),
            })
            .where(eq(teams.id, createdTeam.id))
            .catch(() => {});
        }
      });
    }

    scheduleRegistrationBackup(event, createdTeam);

    dispatchOpsWebhookInBackground(
      event.settings?.opsWebhook,
      paymentStatus === 'pending' ? 'paymentSubmitted' : 'teamRegistered',
      {
        eventName: event.name,
        title:
          paymentStatus === 'pending'
            ? `New Paid Registration (Review Pending): ${createdTeam.teamId}`
            : `New Team Registered: ${createdTeam.teamId}`,
        summary: `${createdTeam.teamName} registered for ${createdTeam.track} (${createdTeam.members.length} members).`,
        severity: paymentStatus === 'pending' ? 'warning' : 'success',
        fields: [
          { name: 'Team ID', value: createdTeam.teamId },
          { name: 'Team Name', value: createdTeam.teamName },
          { name: 'Track', value: createdTeam.track },
          { name: 'Payment', value: paymentStatus === 'pending' ? `Pending (INR ${paymentAmount})` : 'Free' },
        ],
      }
    );

    recordMetric('hackx.registration.outcome', 1, {
      outcome: 'success',
      payment_mode: paymentStatus === 'pending' ? 'paid' : 'free',
    });
    recordMetric('hackx.registration.duration_ms', Math.round(performance.now() - startedAt), {
      outcome: 'success',
    });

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
    const pgErr = unwrapPgError(error);
    recordMetric('hackx.registration.outcome', 1, {
      outcome: pgErr?.code === '23505' ? 'duplicate' : 'error',
    });
    recordMetric('hackx.registration.duration_ms', Math.round(performance.now() - startedAt), {
      outcome: 'error',
    });
    console.error('Registration error:', {
      code: pgErr?.code,
      constraint: pgErr?.constraint,
      detail: pgErr?.detail,
      message: pgErr?.message || (error instanceof Error ? error.message : String(error)),
    });
    if (pgErr?.code === '23505') {
      return NextResponse.json(
        { error: 'A team or member with these details is already registered for this event.' },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: 'An unexpected error occurred during registration' },
      { status: 500 }
    );
  }
}
