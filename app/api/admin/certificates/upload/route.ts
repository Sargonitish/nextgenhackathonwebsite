import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { uploadStreamToCloudinary } from '@/lib/cloudinary';
import { isAllowedRasterImageBuffer } from '@/lib/imageValidation';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    await requireRole('admin');
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const eventSlug = (formData.get('eventSlug') as string) || 'common';

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }
    if (file.size > 8 * 1024 * 1024) {
      return NextResponse.json({ error: 'Template exceeds 8MB limit' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!isAllowedRasterImageBuffer(buffer, file.type)) {
      return NextResponse.json(
        { error: 'Only PNG, JPG, and WebP certificate templates are allowed (SVG is blocked).' },
        { status: 400 }
      );
    }

    const folder = `hackathon/${eventSlug.replace(/[^a-zA-Z0-9_-]/g, '')}/certificates`;
    const result = await uploadStreamToCloudinary(buffer, folder);
    return NextResponse.json({ url: result.url, publicId: result.publicId });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Admin Certificate Template Upload error:', error);
    return NextResponse.json({ error: 'Failed to upload template' }, { status: 500 });
  }
}
