import { NextRequest, NextResponse } from 'next/server';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { uploadStreamToCloudinary } from '@/lib/cloudinary';
import { isAllowedRasterImageBuffer } from '@/lib/imageValidation';

export const dynamic = 'force-dynamic';

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole('organizer');

    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: 'Invalid file format. Allowed: JPG, PNG, WebP' },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: 'File size must be between 1 byte and 5MB' },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (!isAllowedRasterImageBuffer(buffer, file.type)) {
      return NextResponse.json(
        { error: 'Invalid image file. Only genuine JPG, PNG, or WebP images are accepted.' },
        { status: 400 }
      );
    }

    const folder = `hackathon/organizers/${user.id}`;
    const result = await uploadStreamToCloudinary(buffer, folder);

    return NextResponse.json({
      url: result.url,
      publicId: result.publicId,
    });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    const message = error instanceof Error ? error.message : 'Upload failed';
    return NextResponse.json(
      { error: message || 'Upload failed' },
      { status: 500 }
    );
  }
}
