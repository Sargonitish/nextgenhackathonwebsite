import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { getActiveEvent } from '@/lib/activeEvent';
import Team from '@/models/Team';
import { checkRateLimit } from '@/lib/rateLimit';
import { verifyGoogleIdToken, GoogleTokenError } from '@/lib/googleAuth';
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
      verifiedUser = await verifyGoogleIdToken(googleToken);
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

    await connectDB();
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
      const existingTeam = await Team.findOne({
        eventId: event._id,
        teamId: cleanTeamId,
      })
        .select('leaderGoogleId paymentStatus members')
        .lean();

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

      const expectedAmount = computePaymentAmount(
        event.settings?.payment,
        existingTeam.members?.length || 1
      );

      // Atomic update: only owner + only while paymentStatus === 'rejected'
      const updated = await Team.findOneAndUpdate(
        {
          eventId: event._id,
          teamId: cleanTeamId,
          leaderGoogleId: verifiedUser.googleId,
          paymentStatus: 'rejected',
        },
        {
          $set: {
            paymentStatus: 'pending',
            paymentAmount: expectedAmount,
            paymentRef: cleanUtr,
            paymentScreenshotId,
            paymentRejectionReason: null,
          },
        },
        { new: true }
      ).lean();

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
      if (err?.code === 11000) {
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
