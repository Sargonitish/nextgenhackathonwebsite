import { NextRequest, NextResponse } from 'next/server';
import { and, count, eq } from 'drizzle-orm';
import { db, teams, teamMembers } from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';
import { checkRateLimit } from '@/lib/rateLimit';
import { GoogleTokenError } from '@/lib/googleAuth';
import { resolveVerifiedStudent } from '@/lib/betterAuth';
import { resubmitPaymentSchema } from '@/lib/validators';
import {
  computePaymentAmount,
  isScreenshotOwnedByUser,
  normalizeUtr,
} from '@/lib/payment';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
    const ipRate = await checkRateLimit(`resubmit-payment:ip:${ip}`, 20, 10 * 60 * 1000);
    if (!ipRate.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    const body = await request.json();
    const validation = resubmitPaymentSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.errors[0]?.message || 'Invalid resubmission data' },
        { status: 400 }
      );
    }

    const { teamId, googleToken, paymentRef, paymentScreenshotId } = validation.data;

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
        { error: 'Invalid Google authentication token.' },
        { status: 401 }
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
          paymentStatus: teams.paymentStatus,
        })
        .from(teams)
        .where(and(eq(teams.eventId, event.id), eq(teams.teamId, cleanTeamId)))
        .limit(1);

      const existingTeam = existingRows[0];
      if (!existingTeam) {
        return NextResponse.json({ error: 'Team not found.' }, { status: 404 });
      }
      if (existingTeam.leaderGoogleId !== verifiedUser.googleId) {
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
            eq(teams.eventId, event.id),
            eq(teams.teamId, cleanTeamId),
            eq(teams.leaderGoogleId, verifiedUser.googleId),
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

      return NextResponse.json({
        success: true,
        teamId: updated.teamId,
        paymentStatus: updated.paymentStatus,
        paymentAmount: updated.paymentAmount,
      });
    } catch (err: any) {
      if (err?.code === '23505') {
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
