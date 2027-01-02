import { NextRequest, NextResponse } from 'next/server';
import { and, count, eq, ne } from 'drizzle-orm';
import { db, teams, teamMembers } from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';
import { unwrapPgError } from '@/lib/dbHelpers';
import { checkRateLimit } from '@/lib/rateLimit';
import { getTrustedClientIp } from '@/lib/requestIp';
import { GoogleTokenError } from '@/lib/googleAuth';
import { resolveVerifiedStudent } from '@/lib/betterAuth';
import { resubmitPaymentSchema } from '@/lib/validators';
import {
  computePaymentAmount,
  isScreenshotOwnedByUser,
  normalizeUtr,
} from '@/lib/payment';
import { scheduleActivityLogBackup } from '@/lib/googleFormBackup';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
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
        { error: 'Invalid Google authentication token.' },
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

    const validation = resubmitPaymentSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || 'Invalid resubmission data' },
        { status: 400 }
      );
    }

    const { teamId, paymentRef, paymentScreenshotId } = validation.data;

    const ip = getTrustedClientIp(request);
    const ipRate = await checkRateLimit(`resubmit-payment:ip:${ip}`, 20, 10 * 60 * 1000);
    if (!ipRate.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    const cleanUtr = normalizeUtr(paymentRef);
    if (!cleanUtr) {
      return NextResponse.json(
        { error: 'UTR / Transaction ID must be 8 to 24 alphanumeric characters.' },
        { status: 400 }
      );
    }

    const event = await getActiveEvent({ bypassCache: true });
    if (!event) {
      return NextResponse.json({ error: 'No active event found.' }, { status: 404 });
    }

    if (!isScreenshotOwnedByUser(paymentScreenshotId, verifiedUser.googleId, event.slug)) {
      return NextResponse.json(
        { error: 'Payment screenshot does not belong to your signed-in Google account.' },
        { status: 403 }
      );
    }

    const cleanTeamId = teamId.toUpperCase().trim();

    try {
      const existingRows = await db
        .select({
          id: teams.id,
          leaderGoogleId: teams.leaderGoogleId,
          leaderEmail: teams.leaderEmail,
          paymentStatus: teams.paymentStatus,
        })
        .from(teams)
        .where(and(eq(teams.eventId, event.id), eq(teams.teamId, cleanTeamId)))
        .limit(1);

      const existingTeam = existingRows[0];
      if (!existingTeam) {
        return NextResponse.json({ error: 'Team not found.' }, { status: 404 });
      }
      const isAuthorizedLeader =
        existingTeam.leaderGoogleId === verifiedUser.googleId ||
        (verifiedUser.emailVerified &&
          existingTeam.leaderEmail.toLowerCase().trim() === verifiedUser.email.toLowerCase().trim());
      if (!isAuthorizedLeader) {
        return NextResponse.json(
          { error: 'Only the Google account that registered this team can resubmit payment.' },
          { status: 403 }
        );
      }
      if (existingTeam.paymentStatus !== 'rejected') {
        return NextResponse.json(
          { error: 'Payment can only be resubmitted when status is rejected.' },
          { status: 409 }
        );
      }

      const duplicateUtrRows = await db
        .select({ id: teams.id })
        .from(teams)
        .where(
          and(
            eq(teams.eventId, event.id),
            eq(teams.paymentRef, cleanUtr),
            ne(teams.id, existingTeam.id)
          )
        )
        .limit(1);
      if (duplicateUtrRows.length > 0) {
        return NextResponse.json(
          { error: 'This transaction ID (UTR) has already been used by another team.' },
          { status: 409 }
        );
      }

      const memberCountRows = await db
        .select({ value: count() })
        .from(teamMembers)
        .where(eq(teamMembers.teamRecordId, existingTeam.id));
      const memberCount = Number(memberCountRows[0]?.value ?? 1);

      const expectedAmount = computePaymentAmount(event.settings?.payment, memberCount || 1);

      const updatedRows = await db
        .update(teams)
        .set({
          paymentStatus: 'pending',
          paymentAmount: expectedAmount,
          paymentRef: cleanUtr,
          paymentScreenshotId,
          paymentRejectionReason: null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(teams.id, existingTeam.id),
            eq(teams.paymentStatus, 'rejected')
          )
        )
        .returning();

      const updated = updatedRows[0];
      if (!updated) {
        return NextResponse.json(
          { error: 'Payment status changed concurrently. Please refresh and check your status.' },
          { status: 409 }
        );
      }

      scheduleActivityLogBackup(event, {
        category: 'payments',
        action: 'payment_resubmitted',
        actor: verifiedUser.email,
        target: updated.teamId,
        status: 'pending',
        details: `Resubmitted UTR ${cleanUtr} for INR ${expectedAmount}`,
      });

      return NextResponse.json({
        success: true,
        teamId: updated.teamId,
        paymentStatus: updated.paymentStatus,
        paymentAmount: updated.paymentAmount,
      });
    } catch (err: any) {
      if (unwrapPgError(err)?.code === '23505') {
        return NextResponse.json(
          { error: 'This transaction ID (UTR) has already been used by another team.' },
          { status: 409 }
        );
      }
      throw err;
    }
  } catch (error) {
    console.error('Resubmit payment error:', error);
    return NextResponse.json(
      { error: 'Failed to resubmit payment details.' },
      { status: 500 }
    );
  }
}
