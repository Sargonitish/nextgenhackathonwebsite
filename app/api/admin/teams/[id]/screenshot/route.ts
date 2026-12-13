import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Team from '@/models/Team';
import { requireRole } from '@/lib/auth';
import { getSignedPaymentDownloadUrl } from '@/lib/cloudinary';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await requireRole('admin');
    await connectDB();

    const team = await Team.findById(params.id)
      .select('paymentScreenshotId teamId')
      .lean();

    if (!team) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    if (!team.paymentScreenshotId) {
      return NextResponse.json(
        { error: 'No payment screenshot uploaded for this team.' },
        { status: 404 }
      );
    }

    const signedUrl = getSignedPaymentDownloadUrl(team.paymentScreenshotId);
    return NextResponse.json({ url: signedUrl });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Signed payment screenshot error:', error);
    return NextResponse.json(
      { error: 'Failed to generate signed screenshot URL' },
      { status: 500 }
    );
  }
}
