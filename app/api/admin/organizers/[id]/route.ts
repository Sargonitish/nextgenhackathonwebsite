import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { eq } from 'drizzle-orm';
import { db, organizers } from '@/db';
import { requireRole, getAuthErrorStatus } from '@/lib/auth';
import { withId } from '@/lib/dbHelpers';
import { organizerPermissionsSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await requireRole('admin');

    const rows = await db
      .select()
      .from(organizers)
      .where(eq(organizers.id, params.id))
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

    return NextResponse.json({ organizer: withId(organizer) });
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
  { params }: { params: { id: string } }
) {
  try {
    await requireRole('admin');

    const body = await request.json();
    const rows = await db
      .select()
      .from(organizers)
      .where(eq(organizers.id, params.id))
      .limit(1);
    const existing = rows[0];
    if (!existing) {
      return NextResponse.json({ error: 'Organizer not found' }, { status: 404 });
    }

    const updates: Partial<typeof organizers.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (body.name) updates.name = body.name.trim();
    if (body.phone) updates.phone = body.phone.trim();
    if (body.college) updates.college = body.college.trim();
    if (body.department) updates.department = body.department.trim();
    if (body.duty) updates.duty = body.duty;
    if (body.photoUrl !== undefined) updates.photoUrl = body.photoUrl;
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
    if (body.showOnWebsite !== undefined) updates.showOnWebsite = body.showOnWebsite;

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
      organizer: withId(updatedRows[0]),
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
  { params }: { params: { id: string } }
) {
  try {
    await requireRole('admin');

    const deleted = await db
      .delete(organizers)
      .where(eq(organizers.id, params.id))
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
