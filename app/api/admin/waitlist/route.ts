import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq } from 'drizzle-orm';
import { db, events, waitlistEntries } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { getSiteUrl } from '@/lib/siteUrl';
import { sendMail } from '@/lib/mailer';
import { escapeHtml } from '@/lib/emailRender';

export const dynamic = 'force-dynamic';

async function resolveEvent(eventIdParam: string | null) {
  if (eventIdParam) {
    const rows = await db.select().from(events).where(eq(events.id, eventIdParam)).limit(1);
    return rows[0] || null;
  }
  const rows = await db
    .select()
    .from(events)
    .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
    .limit(1);
  return rows[0] || null;
}

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');
    const event = await resolveEvent(request.nextUrl.searchParams.get('event'));
    if (!event) {
      return NextResponse.json({ eventId: null, entries: [] });
    }

    const rows = await db
      .select({
        id: waitlistEntries.id,
        teamName: waitlistEntries.teamName,
        track: waitlistEntries.track,
        leaderName: waitlistEntries.leaderName,
        leaderEmail: waitlistEntries.leaderEmail,
        leaderPhone: waitlistEntries.leaderPhone,
        college: waitlistEntries.college,
        memberCount: waitlistEntries.memberCount,
        status: waitlistEntries.status,
        inviteExpiresAt: waitlistEntries.inviteExpiresAt,
        createdAt: waitlistEntries.createdAt,
      })
      .from(waitlistEntries)
      .where(eq(waitlistEntries.eventId, event.id))
      .orderBy(asc(waitlistEntries.createdAt));

    return NextResponse.json({ eventId: event.id, eventName: event.name, entries: rows });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    console.error('GET /api/admin/waitlist error:', error);
    return NextResponse.json({ error: 'Failed to load waitlist' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireRole('admin');
    const body = await request.json().catch(() => null);
    if (!body || typeof body.entryId !== 'string') {
      return NextResponse.json({ error: 'Waitlist entry ID is required' }, { status: 400 });
    }

    const [entry] = await db
      .select()
      .from(waitlistEntries)
      .where(eq(waitlistEntries.id, body.entryId))
      .limit(1);

    if (!entry) {
      return NextResponse.json({ error: 'Waitlist entry not found' }, { status: 404 });
    }

    if (entry.status === 'converted') {
      return NextResponse.json(
        { error: 'This waitlist entry has already been converted to a registered team.' },
        { status: 409 }
      );
    }

    const [event] = await db
      .select()
      .from(events)
      .where(eq(events.id, entry.eventId))
      .limit(1);

    const rawToken = crypto.randomBytes(20).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await db
      .update(waitlistEntries)
      .set({
        status: 'invited',
        inviteTokenHash: tokenHash,
        inviteExpiresAt: expiresAt,
        updatedAt: new Date(),
      })
      .where(eq(waitlistEntries.id, entry.id));

    const inviteUrl = `${getSiteUrl()}/register?invite=${rawToken}`;
    let emailSent = false;
    let emailError: string | null = null;

    if (event?.emailSettings?.enabled) {
      const safeLeaderName = escapeHtml(entry.leaderName);
      const safeTeamName = escapeHtml(entry.teamName);
      const safeEventName = escapeHtml(event.name);
      const safeInviteUrl = escapeHtml(inviteUrl);
      const mailRes = await sendMail({
        to: entry.leaderEmail,
        subject: `[${event.name}] Your Waitlist Spot Is Open!`,
        html: `<p>Hi ${safeLeaderName},</p><p>A team slot has opened for <strong>${safeTeamName}</strong> at <strong>${safeEventName}</strong>.</p><p>Complete your registration within 24 hours using your personal invite link:</p><p><a href="${safeInviteUrl}">${safeInviteUrl}</a></p>`,
        text: `Hi ${entry.leaderName}, a team slot has opened for ${entry.teamName} at ${event.name}. Register within 24 hours: ${inviteUrl}`,
        senderName: event.emailSettings.senderName,
        replyTo: event.emailSettings.replyTo,
        emailEnabled: event.emailSettings.enabled,
        dailyLimit: event.emailSettings.dailyLimit,
        meta: {
          eventId: event.id,
          templateKey: 'waitlist',
          triggeredBy: { type: 'admin', id: admin.id, name: admin.name },
        },
      }).catch((e: any) => ({ ok: false, error: e?.message || 'Email send failed' }));

      emailSent = Boolean(mailRes?.ok);
      if (!emailSent && mailRes && 'error' in mailRes) {
        emailError = String(mailRes.error || '');
      }
    }

    return NextResponse.json({
      success: true,
      inviteUrl,
      expiresAt: expiresAt.toISOString(),
      emailSent,
      emailError,
    });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    console.error('POST /api/admin/waitlist error:', error);
    return NextResponse.json({ error: 'Failed to promote waitlist entry' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireRole('admin');
    const id = request.nextUrl.searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Waitlist entry ID is required' }, { status: 400 });
    }
    await db.delete(waitlistEntries).where(eq(waitlistEntries.id, id));
    return NextResponse.json({ success: true });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    return NextResponse.json({ error: 'Failed to delete waitlist entry' }, { status: 500 });
  }
}
