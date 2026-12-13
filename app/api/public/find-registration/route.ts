import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Event from '@/models/Event';
import Team from '@/models/Team';
import { checkRateLimit } from '@/lib/rateLimit';
import { verifyGoogleIdToken, GoogleTokenError } from '@/lib/googleAuth';
import { getEffectivePaymentStatus, isTicketAllowed } from '@/lib/payment';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';

    // Rate limit: 15 search attempts per IP per 10 minutes
    const rateCheck = await checkRateLimit(`find-reg:${ip}`, 15, 10 * 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many search attempts. Please wait 10 minutes.' },
        { status: 429 }
      );
    }

    const body = await request.json();
    const { leaderEmail, phone, googleToken } = body;

    await connectDB();
    const activeEvent = await Event.findOne({ isActive: true, isArchived: false }).lean();
    if (!activeEvent) {
      return NextResponse.json({ error: 'No active event found' }, { status: 404 });
    }

    let team = null;

    // 1. Verified Google ID Token Lookup (verified cryptographically via Google JWKS)
    if (googleToken) {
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
        throw err;
      }

      team = await Team.findOne({
        eventId: activeEvent._id,
        $or: [
          { leaderGoogleId: verifiedUser.googleId },
          { leaderEmail: verifiedUser.email },
          { 'members.email': verifiedUser.email },
        ],
      }).lean();
    } else if (leaderEmail && phone) {
      // 2. Standard Email + Phone Lookup
      const cleanEmail = String(leaderEmail).toLowerCase().trim();
      const cleanPhone = String(phone).trim();

      team = await Team.findOne({
        eventId: activeEvent._id,
        leaderEmail: cleanEmail,
        'members.phone': cleanPhone,
      }).lean();
    } else {
      return NextResponse.json(
        { error: 'Provide a valid Google ID token or leader email and phone number.' },
        { status: 400 }
      );
    }

    if (!team) {
      return NextResponse.json(
        { error: 'No matching team ticket found.' },
        { status: 404 }
      );
    }

    const paymentStatus = getEffectivePaymentStatus(team);

    if (!isTicketAllowed(team)) {
      // Never return checkinToken/QR for pending or rejected teams
      return NextResponse.json({
        success: true,
        teamId: team.teamId,
        teamName: team.teamName,
        paymentStatus,
        paymentAmount: team.paymentAmount ?? 0,
        paymentRejectionReason: team.paymentRejectionReason || null,
      });
    }

    return NextResponse.json({
      success: true,
      teamId: team.teamId,
      teamName: team.teamName,
      paymentStatus,
      token: team.checkinToken,
    });
  } catch (error) {
    console.error('Find registration error:', error);
    return NextResponse.json({ error: 'Search failed' }, { status: 500 });
  }
}
