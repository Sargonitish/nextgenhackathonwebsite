import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import crypto from 'crypto';
import { eq, sql } from 'drizzle-orm';
import { db, organizers } from '@/db';
import { requireRole, hashPassword, getAuthErrorStatus } from '@/lib/auth';
import { organizerDecisionSchema } from '@/lib/validators';
import { withId } from '@/lib/dbHelpers';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    const admin = await requireRole('admin');

    const body = await request.json();
    const validation = organizerDecisionSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || 'Invalid decision parameters' },
        { status: 400 }
      );
    }

    const { action, duty, permissions, showOnWebsite, reason } = validation.data;
    const rows = await db
      .select()
      .from(organizers)
      .where(eq(organizers.id, resolvedParams.id))
      .limit(1);
    const organizer = rows[0];

    if (!organizer) {
      return NextResponse.json({ error: 'Organizer not found' }, { status: 404 });
    }

    const updates: Partial<typeof organizers.$inferInsert> = {
      updatedAt: new Date(),
    };

    switch (action) {
      case 'approve':
        updates.status = 'approved';
        updates.approvedAt = new Date();
        updates.approvedBy = admin.name;
        if (duty) updates.duty = duty;
        if (permissions) {
          updates.permissions = {
            checkin: Boolean(permissions.checkin),
            viewTeams: Boolean(permissions.viewTeams),
            viewContacts: Boolean(permissions.viewContacts),
            managePayments: Boolean(permissions.managePayments),
            manageCertificates: Boolean(permissions.manageCertificates),
            judgeProjects: Boolean(permissions.judgeProjects),
          };
        }
        if (showOnWebsite !== undefined) updates.showOnWebsite = showOnWebsite;
        break;

      case 'reject':
        if (!reason || !reason.trim()) {
          return NextResponse.json(
            { error: 'A rejection reason is required so the organizer is informed.' },
            { status: 400 }
          );
        }
        updates.status = 'rejected';
        updates.rejectReason = reason.trim();
        break;

      case 'suspend':
        updates.status = 'suspended';
        updates.sessionVersion = (organizer.sessionVersion || 0) + 1;
        break;

      case 'reactivate':
        updates.status = 'approved';
        break;

      case 'reset-password': {
        const tempPassword = `hx_${crypto.randomBytes(4).toString('hex')}!A`;
        await db
          .update(organizers)
          .set({
            passwordHash: await hashPassword(tempPassword),
            sessionVersion: sql`${organizers.sessionVersion} + 1`,
            failedAttempts: 0,
            lockUntil: null,
            updatedAt: new Date(),
          })
          .where(eq(organizers.id, organizer.id));

        try {
          revalidatePath('/');
        } catch (e) {
          console.warn('Cache revalidation warning:', e);
        }

        return NextResponse.json({
          success: true,
          message: 'Temporary password generated successfully.',
          tempPassword,
        });
      }

      default:
        return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
    }

    const updatedRows = await db
      .update(organizers)
      .set(updates)
      .where(eq(organizers.id, organizer.id))
      .returning();

    try {
      revalidatePath('/');
    } catch (e) {
      console.warn('Cache revalidation warning:', e);
    }

    const {
      passwordHash: _ph,
      submittedIp: _ip,
      sessionVersion: _sv,
      ...safeOrganizer
    } = updatedRows[0];

    return NextResponse.json({
      success: true,
      message: `Organizer action "${action}" completed successfully.`,
      organizer: withId(safeOrganizer),
    });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('Organizer decision error:', error);
    return NextResponse.json({ error: 'Failed to process organizer decision' }, { status: 500 });
  }
}
