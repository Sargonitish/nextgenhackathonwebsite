import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, organizers } from '@/db';
import { requireRole, hashPassword, comparePassword } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireRole('organizer');
    const organizer = user.organizerDoc;

    if (!organizer) {
      return NextResponse.json({ error: 'Organizer not found' }, { status: 404 });
    }

    return NextResponse.json({
      organizer: {
        id: organizer.id,
        name: organizer.name,
        email: organizer.email,
        phone: organizer.phone,
        college: organizer.college,
        department: organizer.department,
        yearOrDesignation: organizer.yearOrDesignation,
        type: organizer.type,
        duty: organizer.duty,
        note: organizer.note,
        photoUrl: organizer.photoUrl,
        username: organizer.username,
        permissions: organizer.permissions,
        status: organizer.status,
        checkinsDone: organizer.checkinsDone,
        createdAt: organizer.createdAt,
      },
    });
  } catch (error: any) {
    if (error.message === 'UNAUTHORIZED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (error.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    return NextResponse.json({ error: error.message || 'Server error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireRole('organizer');
    const organizer = user.organizerDoc!;

    const body = await request.json();
    const { name, phone, photoUrl, currentPassword, newPassword } = body;

    const rows = await db
      .select()
      .from(organizers)
      .where(eq(organizers.id, organizer.id))
      .limit(1);
    const doc = rows[0];
    if (!doc) {
      return NextResponse.json({ error: 'Organizer not found' }, { status: 404 });
    }

    const updates: Partial<typeof organizers.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (name && typeof name === 'string' && name.trim()) {
      updates.name = name.trim();
    }
    if (phone && typeof phone === 'string' && phone.trim()) {
      const cleanPhone = phone.trim().replace(/\D/g, '');
      if (cleanPhone.length !== 10) {
        return NextResponse.json(
          { error: 'Phone must be a valid 10-digit number' },
          { status: 400 }
        );
      }
      updates.phone = cleanPhone;
    }
    if (photoUrl !== undefined) {
      updates.photoUrl = photoUrl;
    }

    if (newPassword) {
      if (!currentPassword) {
        return NextResponse.json(
          { error: 'Current password is required to set a new password' },
          { status: 400 }
        );
      }
      const match = await comparePassword(currentPassword, doc.passwordHash);
      if (!match) {
        return NextResponse.json(
          { error: 'Current password is incorrect' },
          { status: 400 }
        );
      }
      if (newPassword.length < 8) {
        return NextResponse.json(
          { error: 'New password must be at least 8 characters long' },
          { status: 400 }
        );
      }
      updates.passwordHash = await hashPassword(newPassword);
    }

    const updatedRows = await db
      .update(organizers)
      .set(updates)
      .where(eq(organizers.id, doc.id))
      .returning();
    const updated = updatedRows[0];

    return NextResponse.json({
      success: true,
      message: 'Profile updated successfully',
      organizer: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        phone: updated.phone,
        college: updated.college,
        department: updated.department,
        yearOrDesignation: updated.yearOrDesignation,
        type: updated.type,
        duty: updated.duty,
        photoUrl: updated.photoUrl,
        username: updated.username,
        permissions: updated.permissions,
        status: updated.status,
        checkinsDone: updated.checkinsDone,
      },
    });
  } catch (error: any) {
    if (error.message === 'UNAUTHORIZED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (error.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    return NextResponse.json({ error: error.message || 'Server error' }, { status: 500 });
  }
}
