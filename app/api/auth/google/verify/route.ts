import { NextRequest, NextResponse } from 'next/server';
import { verifyGoogleIdToken, GoogleTokenError } from '@/lib/googleAuth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const token = body.credential || body.idToken;

    if (!token) {
      return NextResponse.json({ error: 'Missing Google credential token' }, { status: 400 });
    }

    const user = await verifyGoogleIdToken(token);

    return NextResponse.json({
      success: true,
      user,
    });
  } catch (error: any) {
    if (error instanceof GoogleTokenError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    console.error('Google token verification error:', error);
    return NextResponse.json(
      { error: 'Failed to verify Google token' },
      { status: 500 }
    );
  }
}
