import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { eq } from 'drizzle-orm';
import { db, eventReviews } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { adminReviewPatchSchema } from '@/lib/reviews';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    await requireRole('admin');

    const [existing] = await db
      .select()
      .from(eventReviews)
      .where(eq(eventReviews.id, resolvedParams.id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: 'Review not found' }, { status: 404 });
    }

    const body = await request.json();
    const parsed = adminReviewPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid update payload' },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const nextPublished = data.published !== undefined ? data.published : existing.published;
    const nextFeatured = data.featured !== undefined ? data.featured : existing.featured;

    // Enforce consent: non-consented reviews can never be published or featured
    if (!existing.allowPublic && (nextPublished || nextFeatured)) {
      return NextResponse.json(
        {
          error:
            'This participant did not consent to public display (allowPublic is off). It cannot be published or featured.',
        },
        { status: 400 }
      );
    }

    const updates: Partial<typeof eventReviews.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (data.published !== undefined) {
      updates.published = data.published;
      if (!data.published) {
        updates.featured = false;
      }
    }
    if (data.featured !== undefined) {
      updates.featured = data.featured;
      if (data.featured) {
        updates.published = true;
      }
    }
    if (data.displayFeedback !== undefined) {
      const cleaned = data.displayFeedback ? data.displayFeedback.trim() : null;
      updates.displayFeedback = cleaned && cleaned.length > 0 ? cleaned : null;
      updates.editedAt = updates.displayFeedback ? new Date() : null;
    }

    const [updated] = await db
      .update(eventReviews)
      .set(updates)
      .where(eq(eventReviews.id, resolvedParams.id))
      .returning();

    try {
      revalidatePath('/review');
    } catch {}

    return NextResponse.json({ success: true, review: updated });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('PATCH /api/admin/reviews/[id] error:', error);
    return NextResponse.json({ error: 'Failed to update review' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    await requireRole('admin');

    const [deleted] = await db
      .delete(eventReviews)
      .where(eq(eventReviews.id, resolvedParams.id))
      .returning({ id: eventReviews.id });

    if (!deleted) {
      return NextResponse.json({ error: 'Review not found' }, { status: 404 });
    }

    try {
      revalidatePath('/review');
    } catch {}

    return NextResponse.json({ success: true, id: deleted.id });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('DELETE /api/admin/reviews/[id] error:', error);
    return NextResponse.json({ error: 'Failed to delete review' }, { status: 500 });
  }
}
