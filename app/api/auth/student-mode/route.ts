import { NextResponse } from 'next/server';
import { isBetterAuthGoogleConfigured } from '@/lib/betterAuth';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    betterAuthGoogle: isBetterAuthGoogleConfigured(),
  });
}
