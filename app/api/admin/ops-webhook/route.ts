import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, events } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { invalidateActiveEventCache } from '@/lib/activeEvent';
import {
  normalizeOpsWebhookConfig,
  postOpsWebhook,
  validateOpsWebhookUrl,
} from '@/lib/opsWebhook';

export const dynamic = 'force-dynamic';

async function resolveEvent(eventId?: string | null) {
  if (eventId) {
    const rows = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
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
    const eventId = new URL(request.url).searchParams.get('event');
    const event = await resolveEvent(eventId);
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }
    return NextResponse.json({
      eventId: event.id,
      eventName: event.name,
      config: normalizeOpsWebhookConfig(event.settings?.opsWebhook),
    });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    return NextResponse.json({ error: 'Failed to load webhook settings' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    await requireRole('admin');
    const body = await request.json();
    const event = await resolveEvent(body?.eventId);
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const nextConfig = normalizeOpsWebhookConfig(body?.config);
    if (nextConfig.webhookUrl) {
      const checked = validateOpsWebhookUrl(nextConfig.webhookUrl);
      if (!checked.ok) {
        return NextResponse.json({ error: checked.error }, { status: 400 });
      }
      nextConfig.webhookUrl = checked.normalizedUrl!;
    } else if (nextConfig.enabled) {
      return NextResponse.json(
        { error: 'Enter a valid Discord or Slack webhook URL before enabling alerts.' },
        { status: 400 }
      );
    }

    const nextSettings = {
      ...event.settings,
      opsWebhook: nextConfig,
    };

    await db
      .update(events)
      .set({ settings: nextSettings, updatedAt: new Date() })
      .where(eq(events.id, event.id));

    invalidateActiveEventCache();

    return NextResponse.json({ success: true, config: nextConfig });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    return NextResponse.json({ error: 'Failed to save webhook settings' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireRole('admin');
    const body = await request.json();
    const event = await resolveEvent(body?.eventId);
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const rawUrl =
      typeof body?.webhookUrl === 'string' && body.webhookUrl.trim()
        ? body.webhookUrl.trim()
        : event.settings?.opsWebhook?.webhookUrl || '';

    const result = await postOpsWebhook(rawUrl, {
      eventName: event.name,
      title: '[TEST] Live Ops Webhook Connected',
      summary: 'Your Discord / Slack channel is connected to HackX real-time event alerts.',
      severity: 'success',
      fields: [
        { name: 'Event', value: event.name },
        { name: 'Status', value: 'Verified' },
      ],
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error || 'Failed to deliver test alert' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Test alert delivered! Check your Discord or Slack channel to confirm.',
    });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    return NextResponse.json({ error: 'Failed to send test alert' }, { status: 500 });
  }
}
