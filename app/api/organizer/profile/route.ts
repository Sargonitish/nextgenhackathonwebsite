import { NextRequest, NextResponse } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { db, organizers } from '@/db';
import {
  requireRole,
  hashPassword,
  comparePassword,
  signSession,
  getAuthErrorStatus,
} from '@/lib/auth';
import { organizerChangePasswordSchema } from '@/lib/validators';
import { isSecureRequest } from '@/lib/requestIp';

export const dynamic = 'force-dynamic';

function validatePhotoUrl(
  raw: unknown
): { ok: true; value: string | null } | { ok: false; error: string } {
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
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('GET /api/organizer/profile error:', error);
    return NextResponse.json({ error: 'Failed to load profile' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireRole('organizer');
    const organizer = user.organizerDoc!;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }
    const { name, phone, photoUrl, currentPassword, newPassword } = body as Record<string, unknown>;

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

    if (name !== undefined) {
      if (typeof name !== 'string') {
        return NextResponse.json({ error: 'Name must be a string' }, { status: 400 });
      }
      if (name.trim()) {
        updates.name = name.trim();
      }
    }
    if (phone !== undefined) {
      if (typeof phone !== 'string') {
        return NextResponse.json({ error: 'Phone must be a string' }, { status: 400 });
      }
      if (phone.trim()) {
        const cleanPhone = phone.trim().replace(/\D/g, '');
        if (cleanPhone.length !== 10) {
          return NextResponse.json(
            { error: 'Phone must be a valid 10-digit number' },
            { status: 400 }
          );
        }
        updates.phone = cleanPhone;
      }
    }
    if (photoUrl !== undefined) {
      const checkedPhoto = validatePhotoUrl(photoUrl);
      if (!checkedPhoto.ok) {
        return NextResponse.json({ error: checkedPhoto.error }, { status: 400 });
      }
      updates.photoUrl = checkedPhoto.value;
    }

    let passwordUpdated = false;
    if (newPassword !== undefined && newPassword !== '') {
      const parsed = organizerChangePasswordSchema.safeParse({
        currentPassword: typeof currentPassword === 'string' ? currentPassword : '',
        newPassword,
      });
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || 'Invalid password format' },
          { status: 400 }
        );
      }

      const match = await comparePassword(parsed.data.currentPassword, doc.passwordHash);
      if (!match) {
        return NextResponse.json(
          { error: 'Current password is incorrect' },
          { status: 400 }
        );
      }

      updates.passwordHash = await hashPassword(parsed.data.newPassword);
      updates.sessionVersion = sql`${organizers.sessionVersion} + 1` as unknown as number;
      passwordUpdated = true;
    }

    const updatedRows = await db
      .update(organizers)
      .set(updates)
      .where(eq(organizers.id, doc.id))
      .returning();
    const updated = updatedRows[0];

    const response = NextResponse.json({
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

    if (passwordUpdated) {
      const sessionToken = await signSession(
        {
          sub: updated.id,
          role: 'organizer',
          name: updated.name,
          ver: updated.sessionVersion,
        },
        '12h'
      );
      const isHttps = isSecureRequest(request);
      response.cookies.set('session', sessionToken, {
        httpOnly: true,
        secure: isHttps,
        sameSite: 'lax',
        path: '/',
        maxAge: 12 * 60 * 60,
      });
    }

    return response;
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('PATCH /api/organizer/profile error:', error);
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
  }
}
