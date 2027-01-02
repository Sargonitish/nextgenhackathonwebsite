import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { eq } from 'drizzle-orm';
import { db, organizers } from '@/db';
import { requireRole, getAuthErrorStatus } from '@/lib/auth';
import { withId } from '@/lib/dbHelpers';
import { organizerPermissionsSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

const ALLOWED_DUTIES = new Set<typeof organizers.$inferInsert['duty']>([
  'registration_desk',
  'tech_support',
  'hospitality',
  'logistics',
  'finance_verification',
  'other',
]);

function sanitizeOrganizer(row: typeof organizers.$inferSelect) {
  const { passwordHash: _ph, submittedIp: _ip, sessionVersion: _sv, ...safe } = row;
  return withId(safe);
}

function validatePhotoUrl(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === null || raw === '') {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Photo URL must be a string or null' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  if (trimmed.length > 1000) {
    return { ok: false, error: 'Photo URL is too long' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'Photo URL must use https://' };
    }
    return { ok: true, value: trimmed };
  } catch {
    return { ok: false, error: 'Photo URL must be a valid https:// URL' };
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    await requireRole('admin');

    const rows = await db
      .select()
      .from(organizers)
      .where(eq(organizers.id, resolvedParams.id))
      .limit(1);
    const organizer = rows[0];
    if (!organizer) {
      return NextResponse.json({ error: 'Organizer not found' }, { status: 404 });
    }
    try {
      revalidatePath('/');
    } catch (e) {
      console.warn('Cache revalidation warning:', e);
    }

    return NextResponse.json({ organizer: sanitizeOrganizer(organizer) });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    return NextResponse.json({ error: 'Failed to retrieve organizer' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    await requireRole('admin');

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }
    const rows = await db
      .select()
      .from(organizers)
      .where(eq(organizers.id, resolvedParams.id))
      .limit(1);
    const existing = rows[0];
    if (!existing) {
      return NextResponse.json({ error: 'Organizer not found' }, { status: 404 });
    }

    const updates: Partial<typeof organizers.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || !body.name.trim()) {
        return NextResponse.json({ error: 'Name must be a non-empty string' }, { status: 400 });
      }
      updates.name = body.name.trim();
    }
    if (body.phone !== undefined) {
      if (typeof body.phone !== 'string' || !body.phone.trim()) {
        return NextResponse.json({ error: 'Phone must be a non-empty string' }, { status: 400 });
      }
      updates.phone = body.phone.trim();
    }
    if (body.college !== undefined) {
      if (typeof body.college !== 'string' || !body.college.trim()) {
        return NextResponse.json({ error: 'College must be a non-empty string' }, { status: 400 });
      }
      updates.college = body.college.trim();
    }
    if (body.department !== undefined) {
      if (typeof body.department !== 'string' || !body.department.trim()) {
        return NextResponse.json({ error: 'Department must be a non-empty string' }, { status: 400 });
      }
      updates.department = body.department.trim();
    }
    if (body.duty !== undefined) {
      if (typeof body.duty !== 'string' || !ALLOWED_DUTIES.has(body.duty as typeof organizers.$inferInsert['duty'])) {
        return NextResponse.json({ error: 'Invalid organizer duty' }, { status: 400 });
      }
      updates.duty = body.duty as typeof organizers.$inferInsert['duty'];
    }
    if (body.photoUrl !== undefined) {
      const checkedPhoto = validatePhotoUrl(body.photoUrl);
      if (!checkedPhoto.ok) {
        return NextResponse.json({ error: checkedPhoto.error }, { status: 400 });
      }
      updates.photoUrl = checkedPhoto.value;
    }
    if (body.permissions !== undefined) {
      const permValidation = organizerPermissionsSchema.safeParse(body.permissions);
      if (!permValidation.success) {
        return NextResponse.json(
          { error: permValidation.error.issues[0]?.message || 'Invalid permissions payload' },
          { status: 400 }
        );
      }
      updates.permissions = {
        checkin: permValidation.data.checkin,
        viewTeams: permValidation.data.viewTeams,
        viewContacts: permValidation.data.viewContacts,
        managePayments: permValidation.data.managePayments,
        manageCertificates: permValidation.data.manageCertificates,
        judgeProjects: permValidation.data.judgeProjects,
      };
    }
    if (body.showOnWebsite !== undefined) {
      if (typeof body.showOnWebsite !== 'boolean') {
        return NextResponse.json({ error: 'showOnWebsite must be a boolean' }, { status: 400 });
      }
      updates.showOnWebsite = body.showOnWebsite;
    }

    const updatedRows = await db
      .update(organizers)
      .set(updates)
      .where(eq(organizers.id, existing.id))
      .returning();

    try {
      revalidatePath('/');
    } catch (e) {
      console.warn('Cache revalidation warning:', e);
    }

    return NextResponse.json({
      success: true,
      message: 'Organizer profile updated successfully',
      organizer: sanitizeOrganizer(updatedRows[0]),
    });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    return NextResponse.json({ error: 'Failed to update organizer' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    await requireRole('admin');

    const deleted = await db
      .delete(organizers)
      .where(eq(organizers.id, resolvedParams.id))
      .returning({ id: organizers.id });

    if (!deleted[0]) {
      return NextResponse.json({ error: 'Organizer not found' }, { status: 404 });
    }
    try {
      revalidatePath('/');
    } catch (e) {
      console.warn('Cache revalidation warning:', e);
    }

    return NextResponse.json({
      success: true,
      message: 'Organizer permanently deleted',
    });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    return NextResponse.json({ error: 'Failed to delete organizer' }, { status: 500 });
  }
}
