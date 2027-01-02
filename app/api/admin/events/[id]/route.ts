import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { count, eq } from 'drizzle-orm';
import { db, events, teams } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { invalidateActiveEventCache } from '@/lib/activeEvent';
import { withId } from '@/lib/dbHelpers';
import {
  EVENT_LIST_SECTION_SCHEMAS,
  resultsSectionSchema,
  settingsSectionSchema,
} from '@/lib/validators';
import { reviewConfigSchema } from '@/lib/reviews';
import { googleFormBackupSchema, normalizeGoogleFormActionUrl } from '@/lib/googleFormBackup';
import { distributionCheckpointsSchema } from '@/lib/venueOps';
import { qrDesignSchema } from '@/lib/visualQr';

export const dynamic = 'force-dynamic';

const EVENT_COLUMN_MAP = {
  id: events.id,
  name: events.name,
  slug: events.slug,
  isActive: events.isActive,
  isArchived: events.isArchived,
  teamIdPrefix: events.teamIdPrefix,
  branding: events.branding,
  content: events.content,
  settings: events.settings,
  emailSettings: events.emailSettings,
  timer: events.timer,
  coordinators: events.coordinators,
  tracks: events.tracks,
  schedule: events.schedule,
  prizes: events.prizes,
  sponsors: events.sponsors,
  gallery: events.gallery,
  faqs: events.faqs,
  certificate: events.certificate,
  createdAt: events.createdAt,
  updatedAt: events.updatedAt,
} as const;

function containsBase64Image(value: unknown): boolean {
  if (typeof value === 'string') {
    return /^data:image\//i.test(value.trim());
  }
  if (Array.isArray(value)) {
    return value.some(containsBase64Image);
  }
  if (value && typeof value === 'object') {
    return Object.values(value).some(containsBase64Image);
  }
  return false;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    await requireRole('admin');

    const fieldsParam = request.nextUrl.searchParams.get('fields');
    if (fieldsParam) {
      const requested = fieldsParam
        .split(',')
        .map((f) => f.trim())
        .filter((f): f is keyof typeof EVENT_COLUMN_MAP => f in EVENT_COLUMN_MAP);

      if (requested.length > 0) {
        const selectShape: Record<string, any> = { id: events.id };
        for (const key of requested) {
          selectShape[key] = EVENT_COLUMN_MAP[key];
        }
        const rows = await db.select(selectShape).from(events).where(eq(events.id, resolvedParams.id)).limit(1);
        if (!rows[0]) {
          return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
        }
        return NextResponse.json({ event: { ...rows[0], _id: rows[0].id } });
      }
    }

    const rows = await db.select().from(events).where(eq(events.id, resolvedParams.id)).limit(1);
    const event = rows[0];
    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    const countRows = await db
      .select({ value: count() })
      .from(teams)
      .where(eq(teams.eventId, event.id));

    return NextResponse.json({
      event: {
        ...withId(event),
        teamsCount: Number(countRows[0]?.value ?? 0),
      },
    });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('Fetch Event ID Error:', error);
    return NextResponse.json({ error: 'Failed to retrieve event' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    await requireRole('admin');

    const body = await request.json();
    const { section, data } = body;

    const rows = await db.select().from(events).where(eq(events.id, resolvedParams.id)).limit(1);
    const event = rows[0];
    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    if (
      ['coordinators', 'sponsors', 'gallery', 'branding'].includes(section) &&
      containsBase64Image(data)
    ) {
      return NextResponse.json(
        { error: 'Base64 data URLs are not allowed. Upload images to Cloudinary first.' },
        { status: 400 }
      );
    }

    const updates: Partial<typeof events.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (section === 'branding') {
      const nextBranding = { ...event.branding, ...data };
      if (data && typeof data === 'object' && 'qrDesign' in data && data.qrDesign !== undefined) {
        const parsedQr = qrDesignSchema.safeParse(data.qrDesign);
        if (!parsedQr.success) {
          return NextResponse.json(
            { error: parsedQr.error.issues[0]?.message || 'Invalid QR design configuration' },
            { status: 400 }
          );
        }
        nextBranding.qrDesign = parsedQr.data;
      }
      updates.branding = nextBranding;
      if (data.name) updates.name = data.name;
      if (data.teamIdPrefix) updates.teamIdPrefix = data.teamIdPrefix.toUpperCase();
    } else if (section === 'content') {
      updates.content = { ...event.content, ...data };
    } else if (section === 'results') {
      const parsed = resultsSectionSchema.safeParse(data);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || 'Invalid results payload' },
          { status: 400 }
        );
      }
      updates.content = {
        ...event.content,
        results: parsed.data,
      };
    } else if (section === 'reviewConfig') {
      const parsed = reviewConfigSchema.safeParse(data);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || 'Invalid review configuration payload' },
          { status: 400 }
        );
      }
      updates.content = {
        ...event.content,
        reviewConfig: parsed.data,
      };
    } else if (section === 'settings') {
      const candidateSettings = {
        ...event.settings,
        ...(data && typeof data === 'object' ? data : {}),
        payment:
          data && typeof data === 'object' && 'payment' in data && data.payment
            ? { ...(event.settings?.payment || {}), ...data.payment }
            : event.settings?.payment,
      };
      const parsed = settingsSectionSchema.safeParse(candidateSettings);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || 'Invalid settings payload' },
          { status: 400 }
        );
      }
      updates.settings = {
        ...event.settings,
        ...parsed.data,
        registrationDeadline: parsed.data.registrationDeadline ?? null,
        maxTeams: parsed.data.maxTeams ?? null,
        organizerSignupCode: parsed.data.organizerSignupCode ?? null,
        googleFormBackup: event.settings?.googleFormBackup,
      };
    } else if (section === 'googleFormBackup') {
      const parsed = googleFormBackupSchema.safeParse(data);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || 'Invalid Google Form backup configuration' },
          { status: 400 }
        );
      }

      const nextBackup = {
        ...parsed.data,
        registrationForm: { ...parsed.data.registrationForm },
        logsForm: { ...parsed.data.logsForm },
      };

      if (nextBackup.registrationForm.formUrl) {
        const regCheck = normalizeGoogleFormActionUrl(nextBackup.registrationForm.formUrl);
        if (!regCheck.ok || !regCheck.formResponseUrl) {
          return NextResponse.json(
            { error: `Registration Form URL: ${regCheck.error}` },
            { status: 400 }
          );
        }
        nextBackup.registrationForm.formUrl = regCheck.formResponseUrl;
      } else if (nextBackup.enabled && nextBackup.registrationForm.enabled) {
        return NextResponse.json(
          { error: 'Registration Form URL is required when Registration Backup is enabled.' },
          { status: 400 }
        );
      }

      if (nextBackup.logsForm.formUrl) {
        const logCheck = normalizeGoogleFormActionUrl(nextBackup.logsForm.formUrl);
        if (!logCheck.ok || !logCheck.formResponseUrl) {
          return NextResponse.json(
            { error: `Activity Logs Form URL: ${logCheck.error}` },
            { status: 400 }
          );
        }
        nextBackup.logsForm.formUrl = logCheck.formResponseUrl;
      } else if (nextBackup.enabled && nextBackup.logsForm.enabled) {
        return NextResponse.json(
          { error: 'Activity Logs Form URL is required when Activity Logs Backup is enabled.' },
          { status: 400 }
        );
      }

      updates.settings = {
        ...event.settings,
        googleFormBackup: nextBackup,
      };
    } else if (section === 'distributionCheckpoints') {
      const parsed = distributionCheckpointsSchema.safeParse(data);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || 'Invalid distribution checkpoints payload' },
          { status: 400 }
        );
      }
      updates.settings = {
        ...event.settings,
        distributionCheckpoints: parsed.data,
      };
    } else if (section === 'emailSettings') {
      updates.emailSettings = {
        enabled: Boolean(data.enabled),
        confirmationMode: data.confirmationMode === 'auto' ? 'auto' : 'manual',
        recipients: data.recipients === 'all_members' ? 'all_members' : 'leader',
        senderName: String(data.senderName || 'HACKX 2026 Team').trim().slice(0, 80),
        replyTo: data.replyTo ? String(data.replyTo).trim() : null,
        dailyLimit: Math.min(2000, Math.max(1, Number(data.dailyLimit) || 450)),
        eventDateText: String(data.eventDateText || '').trim().slice(0, 100),
        activeSenderEmail:
          data.activeSenderEmail !== undefined
            ? data.activeSenderEmail
              ? String(data.activeSenderEmail).trim()
              : null
            : (event.emailSettings?.activeSenderEmail ?? null),
        autoFailover:
          data.autoFailover !== undefined
            ? Boolean(data.autoFailover)
            : (event.emailSettings?.autoFailover ?? true),
      };
    } else if (section in EVENT_LIST_SECTION_SCHEMAS) {
      const listSchema =
        EVENT_LIST_SECTION_SCHEMAS[section as keyof typeof EVENT_LIST_SECTION_SCHEMAS];
      const parsed = listSchema.safeParse(data);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || `Invalid ${section} payload` },
          { status: 400 }
        );
      }
      if (section === 'tracks') {
        updates.tracks = (parsed.data as Array<Record<string, unknown>>).map((item) => ({
          ...item,
          maxTeams: item.maxTeams === null ? undefined : item.maxTeams,
        })) as typeof event.tracks;
      } else {
        (updates as Record<string, unknown>)[section] = parsed.data;
      }
    } else if (section === 'archive') {
      const nextArchived = data.isArchived ?? true;
      updates.isArchived = nextArchived;
      if (nextArchived) {
        updates.isActive = false;
      }
    } else {
      return NextResponse.json({ error: `Unknown section: ${section}` }, { status: 400 });
    }

    const updatedRows = await db
      .update(events)
      .set(updates)
      .where(eq(events.id, event.id))
      .returning();

    invalidateActiveEventCache();

    try {
      revalidatePath('/');
      revalidatePath('/register');
      revalidatePath('/live');
      revalidatePath('/results');
      revalidatePath('/review');
      revalidatePath('/certificate');
      revalidatePath('/tracks/[slug]', 'page');
    } catch (e) {
      console.warn('Cache revalidation warning:', e);
    }

    return NextResponse.json({
      success: true,
      message: 'Event updated successfully',
      event: withId(updatedRows[0]),
    });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('Patch Event Error:', error);
    return NextResponse.json({ error: 'Failed to update event' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    await requireRole('admin');

    const rows = await db.select().from(events).where(eq(events.id, resolvedParams.id)).limit(1);
    const event = rows[0];
    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    if (!event.isArchived) {
      return NextResponse.json(
        { error: 'Cannot delete an active or unarchived event. Archive it first.' },
        { status: 400 }
      );
    }

    const countRows = await db
      .select({ value: count() })
      .from(teams)
      .where(eq(teams.eventId, event.id));
    const teamsCount = Number(countRows[0]?.value ?? 0);
    if (teamsCount > 0) {
      return NextResponse.json(
        { error: `Cannot delete edition with ${teamsCount} registered teams.` },
        { status: 400 }
      );
    }

    await db.delete(events).where(eq(events.id, event.id));

    return NextResponse.json({
      success: true,
      message: 'Archived edition permanently deleted',
    });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('Delete Event Error:', error);
    return NextResponse.json({ error: 'Failed to delete event' }, { status: 500 });
  }
}
