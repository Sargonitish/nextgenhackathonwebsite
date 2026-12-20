import { NextRequest, NextResponse } from 'next/server';
import { uploadStreamToCloudinary } from '@/lib/cloudinary';
import { isAllowedRasterImageBuffer } from '@/lib/imageValidation';
import {
  authorizeCertificateOrganizer,
  handleOrganizerCertError,
} from '@/lib/organizerCertAuth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const { event } = await authorizeCertificateOrganizer(request);
    const formData = await request.formData();
    const file = formData.get('file') as File | null;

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

    const folder = `hackathon/${event.slug.replace(/[^a-zA-Z0-9_-]/g, '')}/certificates`;
    const result = await uploadStreamToCloudinary(buffer, folder);
    return NextResponse.json({ url: result.url, publicId: result.publicId });
  } catch (error: any) {
    return handleOrganizerCertError(error, 'Failed to upload template');
  }
}
