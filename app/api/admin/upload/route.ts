import { NextRequest, NextResponse } from 'next/server';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { uploadStreamToCloudinary } from '@/lib/cloudinary';
import { isAllowedRasterImageBuffer } from '@/lib/imageValidation';

export const dynamic = 'force-dynamic';

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
];

function isGifBuffer(buffer: Buffer): boolean {
  if (buffer.length < 6) return false;
  const header = buffer.subarray(0, 6).toString('ascii');
  return header === 'GIF87a' || header === 'GIF89a';
}

function isSvgBuffer(buffer: Buffer): boolean {
  const head = buffer.subarray(0, 512).toString('utf8').trimStart().toLowerCase();
  return head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'));
}

export async function POST(request: NextRequest) {
  try {
    await requireRole('admin');

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const eventSlug = (formData.get('eventSlug') as string) || 'common';

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: 'Invalid file format. Allowed: JPG, PNG, WebP, GIF (SVG is blocked).' },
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

    if (isSvgBuffer(buffer)) {
      return NextResponse.json(
        { error: 'SVG uploads are blocked for security. Upload PNG, JPG, WebP, or GIF.' },
        { status: 400 }
      );
    }

    const validRaster =
      file.type === 'image/gif'
        ? isGifBuffer(buffer)
        : isAllowedRasterImageBuffer(buffer, file.type);

    if (!validRaster) {
      return NextResponse.json(
        { error: 'Invalid image file. Only genuine JPG, PNG, WebP, or GIF images are accepted.' },
        { status: 400 }
      );
    }

    const folder = `hackathon/${eventSlug.replace(/[^a-zA-Z0-9_-]/g, '')}`;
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
    console.error('Admin Upload Error:', error);
    const message = error instanceof Error ? error.message : 'Failed to upload image';
    return NextResponse.json(
      { error: message || 'Failed to upload image' },
      { status: 500 }
    );
  }
}
