import { NextRequest, NextResponse } from 'next/server';
import { count, desc, eq } from 'drizzle-orm';
import { db, events, teams } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { withId, withIds } from '@/lib/dbHelpers';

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

export async function GET(request: NextRequest) {
  try {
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
        const rows = await db.select(selectShape).from(events).orderBy(desc(events.createdAt));
        return NextResponse.json({
          events: rows.map((r) => ({ ...r, _id: r.id })),
        });
      }
    }

    const [eventRows, teamCounts] = await Promise.all([
      db.select().from(events).orderBy(desc(events.createdAt)),
      db.select({ eventId: teams.eventId, count: count() }).from(teams).groupBy(teams.eventId),
    ]);

    const countMap = new Map<string, number>();
    for (const tc of teamCounts) {
      countMap.set(tc.eventId, Number(tc.count));
    }

    const eventsWithStats = withIds(eventRows).map((ev) => ({
      ...ev,
      teamsCount: countMap.get(ev.id) ?? 0,
    }));

    return NextResponse.json({ events: eventsWithStats });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('Fetch Events Error:', error);
    return NextResponse.json({ error: 'Failed to fetch events' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireRole('admin');

    const body = await request.json();
    const { action, name, slug, teamIdPrefix, sourceEventId } = body;

    if (!name || !slug || !teamIdPrefix) {
      return NextResponse.json(
        { error: 'Name, Slug, and Team ID Prefix are required' },
        { status: 400 }
      );
    }

    const cleanSlug = slug.toLowerCase().trim().replace(/[^a-z0-9-]/g, '-');
    const existingRows = await db
      .select({ id: events.id })
      .from(events)
      .where(eq(events.slug, cleanSlug))
      .limit(1);

    if (existingRows[0]) {
      return NextResponse.json(
        { error: `An edition with slug "${cleanSlug}" already exists.` },
        { status: 409 }
      );
    }

    if (action === 'clone' && sourceEventId) {
      const sourceRows = await db
        .select()
        .from(events)
        .where(eq(events.id, sourceEventId))
        .limit(1);
      const source = sourceRows[0];
      if (!source) {
        return NextResponse.json({ error: 'Source event to clone not found' }, { status: 404 });
      }

      const clonedContent = source.content
        ? {
            ...source.content,
            results: { published: false, entries: [] },
          }
        : source.content;

      const clonedSettings = source.settings
        ? {
            ...source.settings,
            ...(source.settings.submissionConfig
              ? {
                  submissionConfig: {
                    ...source.settings.submissionConfig,
                    publishGallery: false,
                    votingOpen: false,
                  },
                }
              : {}),
          }
        : source.settings;

      const inserted = await db
        .insert(events)
        .values({
          name: name.trim(),
          slug: cleanSlug,
          teamIdPrefix: teamIdPrefix.toUpperCase().trim(),
          isActive: false,
          isArchived: false,
          branding: source.branding,
          content: clonedContent,
          settings: clonedSettings,
          emailSettings: source.emailSettings,
          bulkEmailJob: { running: false, startedBy: null, startedAt: null },
          timer: {
            scheduledStart: null,
            durationMs: source.timer?.durationMs || 86400000,
            status: 'not_started',
            startedAt: null,
            pausedAt: null,
            totalPausedMs: 0,
          },
          coordinators: source.coordinators,
          tracks: source.tracks,
          schedule: source.schedule,
          prizes: source.prizes,
          sponsors: source.sponsors,
          gallery: source.gallery,
          faqs: source.faqs,
        })
        .returning();

      return NextResponse.json({
        success: true,
        message: 'Edition cloned successfully',
        event: withId(inserted[0]),
      });
    }

    const inserted = await db
      .insert(events)
      .values({
        name: name.trim(),
        slug: cleanSlug,
        teamIdPrefix: teamIdPrefix.toUpperCase().trim(),
        isActive: false,
        isArchived: false,
        branding: {
          primaryColor: '#EA580C',
          accentColor: '#F5F5F7',
          sections: {
            hero: true,
            about: true,
            tracks: true,
            schedule: true,
            prizes: true,
            rules: true,
            coordinators: true,
            organizers: true,
            sponsors: true,
            gallery: true,
            faq: true,
            venue: true,
            contact: true,
          },
        },
        content: {
          heroTitle: name.trim(),
          heroTagline: '24 Hours of Code, Innovation & Midnight Building',
          typingWords: ['Build', 'Innovate', 'Disrupt', 'Ship'],
          aboutTitle: `About ${name.trim()}`,
          aboutText: 'The annual flagship college hackathon.',
          rulesText: '### General Rules\n- 2-4 members per team.',
          venueName: 'Campus Auditorium',
          venueAddress: 'College Campus Road',
          contactEmail: 'contact@college.edu',
          contactPhone: '+91 9876543210',
          socials: {},
        },
        timer: {
          scheduledStart: null,
          durationMs: 86400000,
          status: 'not_started',
          startedAt: null,
          pausedAt: null,
          totalPausedMs: 0,
        },
        settings: {
          registrationOpen: true,
          registrationDeadline: null,
          maxTeams: 100,
          minTeamSize: 2,
          maxTeamSize: 4,
          organizerSignupOpen: true,
          organizerSignupCode: null,
          payment: {
            isPaid: false,
            amount: 0,
            feeMode: 'per_team',
            upiId: '',
            upiQrUrl: '',
            instructions: '',
          },
        },
        emailSettings: {
          enabled: false,
          confirmationMode: 'manual',
          recipients: 'leader',
          senderName: 'HACKX 2026 Team',
          replyTo: null,
          dailyLimit: 450,
          eventDateText: '',
        },
        bulkEmailJob: { running: false, startedBy: null, startedAt: null },
        coordinators: [],
        tracks: [],
        schedule: [],
        prizes: [],
        sponsors: [],
        gallery: [],
        faqs: [],
      })
      .returning();

    return NextResponse.json({
      success: true,
      message: 'New blank edition created successfully',
      event: withId(inserted[0]),
    });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('Create Event Error:', error);
    return NextResponse.json({ error: 'Failed to create event' }, { status: 500 });
  }
}
