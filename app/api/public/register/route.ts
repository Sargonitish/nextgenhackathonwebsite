import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import connectDB from '@/lib/db';
import { getActiveEvent } from '@/lib/activeEvent';
import Team from '@/models/Team';
import Counter from '@/models/Counter';
import { teamRegistrationSchema } from '@/lib/validators';
import { checkRateLimit } from '@/lib/rateLimit';
import { verifyGoogleIdToken, GoogleTokenError } from '@/lib/googleAuth';
import { sendTeamTemplateEmail } from '@/lib/mailer';
import {
  computePaymentAmount,
  isScreenshotOwnedByUser,
  normalizeUtr,
} from '@/lib/payment';

export const dynamic = 'force-dynamic';

function mapDuplicateKeyError(error: any, teamName: string): string {
  const keyPattern = error?.keyPattern || {};
  const msg = String(error?.message || '');

  if (keyPattern.teamNameLower || msg.includes('teamNameLower')) {
    return `Team name "${teamName}" is already registered. Please pick a unique name.`;
  }
  if (keyPattern.leaderGoogleId || msg.includes('leaderGoogleId')) {
    return 'This Google account has already registered a team for this event.';
  }
  if (keyPattern['members.email'] || msg.includes('members.email')) {
    return 'One or more team member emails are already registered in another team for this event.';
  }
  if (keyPattern.leaderEmail || msg.includes('leaderEmail')) {
    return 'This leader email has already registered a team for this event.';
  }
  if (keyPattern.paymentRef || msg.includes('paymentRef')) {
    return 'This transaction ID (UTR) has already been used by another team.';
  }
  if (keyPattern.teamId || msg.includes('teamId')) {
    return 'A concurrent registration collided on team ID. Please click submit again.';
  }
  return 'A team with these details is already registered for this event.';
}

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';

    // IP rate limit raised to 120 / 10 min to support campus NAT Wi-Fi bursts
    const ipRateCheck = await checkRateLimit(`register:ip:${ip}`, 120, 10 * 60 * 1000);
    if (!ipRateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many registration requests from this network. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    const body = await request.json();

    // Check honeypot for spam bot detection
    if (body.honeypot) {
      return NextResponse.json({ error: 'Spam detected' }, { status: 400 });
    }

    const validation = teamRegistrationSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.errors[0]?.message || 'Invalid form data' },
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

    // 1. Cryptographically verify Google ID token on the server using jose + Google JWKS
    let verifiedUser;
    try {
      verifiedUser = await verifyGoogleIdToken(googleToken);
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

    // 2. Enforce that the Team Leader email matches the verified Google account email
    const leaderEmail = members[0].email.toLowerCase().trim();
    if (verifiedUser.email !== leaderEmail) {
      return NextResponse.json(
        {
          error: `Team Leader email (${leaderEmail}) must match your signed-in Google account (${verifiedUser.email}).`,
        },
        { status: 400 }
      );
    }

    // 3. Per-Google-account rate limit (15 attempts / 10 min) stored in MongoDB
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

    await connectDB();

    // 4. Fresh active event lookup (bypass cache so payment settings are always current)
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

    // 5. Atomic maxTeams capacity check (skip completely when maxTeams is not set)
    const maxTeams = event.settings?.maxTeams;
    if (typeof maxTeams === 'number' && maxTeams > 0) {
      const capKey = `cap:${event._id.toString()}`;
      // Ensure capacity counter exists initialized to current team count if missing
      await Counter.updateOne(
        { _id: capKey },
        { $setOnInsert: { seq: await Team.countDocuments({ eventId: event._id }) } },
        { upsert: true }
      );
      const capSlot = await Counter.findOneAndUpdate(
        { _id: capKey, seq: { $lt: maxTeams } },
        { $inc: { seq: 1 } },
        { new: true }
      );
      if (!capSlot) {
        return NextResponse.json(
          { error: 'Maximum team capacity has been reached for this hackathon.' },
          { status: 403 }
        );
      }
    }

    // 6. Generate atomic sequential Team ID
    const counterDoc = await Counter.findOneAndUpdate(
      { _id: `team:${event._id.toString()}` },
      { $inc: { seq: 1 } },
      { upsert: true, new: true }
    );

    const prefix = event.teamIdPrefix || 'HACKX';
    const seqPadded = String(counterDoc.seq).padStart(4, '0');
    const teamId = `${prefix}-${seqPadded}`;
    const checkinToken = crypto.randomBytes(16).toString('hex');

    const formattedMembers = members.map((m, index) => ({
      name: m.name.trim(),
      email: m.email.toLowerCase().trim(),
      phone: m.phone.trim(),
      college: m.college.trim(),
      department: m.department.trim(),
      year: m.year,
      registerNumber: (m.registerNumber || '').trim(),
      isLeader: index === 0,
      present: false,
    }));

    // 6b. Validate paid mode fields from fresh Event settings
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

    // 7. Insert directly; rely on unique MongoDB indexes and catch 11000 -> 409
    try {
      const newTeam = await Team.create({
        eventId: event._id,
        teamId,
        teamName: teamName.trim(),
        teamNameLower: teamName.toLowerCase().trim(),
        track: track.trim(),
        members: formattedMembers,
        leaderEmail,
        leaderGoogleId: verifiedUser.googleId,
        isGoogleVerified: true,
        googleAvatar: verifiedUser.avatar || googleAvatar || undefined,
        checkinToken,
        checkedIn: false,
        checkedInAt: null,
        checkedInBy: null,
        paymentStatus,
        paymentAmount,
        paymentRef: cleanPaymentRef,
        paymentScreenshotId: cleanScreenshotId,
      });

      // Auto confirmation email ONLY for free teams (paid teams wait for Admin verification)
      if (
        paymentStatus === 'free' &&
        event.emailSettings?.enabled &&
        event.emailSettings?.confirmationMode === 'auto'
      ) {
        try {
          const emailRes = await Promise.race([
            sendTeamTemplateEmail({
              event,
              team: newTeam,
              templateKey: 'confirmation',
              triggeredBy: { type: 'auto', id: 'system', name: 'Auto Confirmation' },
            }),
            new Promise<{ ok: false; error: string }>((resolve) =>
              setTimeout(() => resolve({ ok: false, error: 'Email send timed out (8s)' }), 8000)
            ),
          ]);

          await Team.updateOne(
            { _id: newTeam._id },
            emailRes.ok
              ? {
                  $set: {
                    emailStatus: 'sent',
                    emailSentAt: new Date(),
                    emailLastError: null,
                  },
                  $inc: { emailSendCount: 1 },
                }
              : {
                  $set: {
                    emailStatus: 'failed',
                    emailLastError: emailRes.error || 'Failed to send confirmation email',
                  },
                }
          ).catch(() => {});
        } catch {}
      }

      if (paymentStatus === 'pending') {
        // Never expose checkinToken/QR for pending teams
        return NextResponse.json({
          success: true,
          teamId: newTeam.teamId,
          teamName: newTeam.teamName,
          paymentStatus: 'pending',
          paymentAmount,
        });
      }

      return NextResponse.json({
        success: true,
        teamId: newTeam.teamId,
        paymentStatus: 'free',
        token: checkinToken,
      });
    } catch (insertError: any) {
      if (insertError?.code === 11000) {
        // Release capacity slot if maxTeams was enforced
        if (typeof maxTeams === 'number' && maxTeams > 0) {
          await Counter.updateOne(
            { _id: `cap:${event._id.toString()}` },
            { $inc: { seq: -1 } }
          ).catch(() => {});
        }
        return NextResponse.json(
          { error: mapDuplicateKeyError(insertError, teamName) },
          { status: 409 }
        );
      }
      throw insertError;
    }
  } catch (error) {
    console.error('Registration API error:', error);
    return NextResponse.json(
      { error: 'Failed to process team registration. Please check your data and retry.' },
      { status: 500 }
    );
  }
}
