import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { and, asc, count, eq, gt, inArray, notInArray } from 'drizzle-orm';
import { db, events, googleFormSync, teamMembers, teams } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { getActiveEvent } from '@/lib/activeEvent';
import { withId } from '@/lib/dbHelpers';
import {
  buildActivityLogFormFields,
  buildRegistrationFormFields,
  DEFAULT_GOOGLE_FORM_BACKUP,
  postToGoogleForm,
  syncSingleTeamToGoogleForm,
} from '@/lib/googleFormBackup';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const backupActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('test_registration'),
    eventId: z.string().optional(),
  }),
  z.object({
    action: z.literal('test_log'),
    eventId: z.string().optional(),
  }),
  z.object({
    action: z.literal('backfill_teams'),
    eventId: z.string().optional(),
    afterTeamId: z.string().optional(),
    batchSize: z.number().int().min(1).max(20).optional().default(10),
  }),
]);

async function resolveEvent(eventId?: string | null) {
  if (eventId) {
    const rows = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
    return rows[0] ? withId(rows[0]) : null;
  }
  return getActiveEvent({ bypassCache: true });
}

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');
    const eventId = request.nextUrl.searchParams.get('event');
    const event = await resolveEvent(eventId);
    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    const [[teamCountRow], [syncedCountRow]] = await Promise.all([
      db.select({ value: count() }).from(teams).where(eq(teams.eventId, event.id)),
      db.select({ value: count() }).from(googleFormSync).where(eq(googleFormSync.eventId, event.id)),
    ]);

    return NextResponse.json({
      eventId: event.id,
      config: event.settings?.googleFormBackup || DEFAULT_GOOGLE_FORM_BACKUP,
      totalTeams: Number(teamCountRow?.value ?? 0),
      totalSynced: Number(syncedCountRow?.value ?? 0),
    });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('GET /api/admin/backup/google-form error:', error);
    return NextResponse.json({ error: 'Failed to load Google Form backup status' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireRole('admin');
    const body = await request.json();
    const parsed = backupActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid action payload' },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const event = await resolveEvent(data.eventId);
    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    const backup = event.settings?.googleFormBackup;
    if (!backup) {
      return NextResponse.json(
        { error: 'Google Form backup is not configured yet. Save your configuration first.' },
        { status: 400 }
      );
    }

    if (data.action === 'test_registration') {
      if (!backup.registrationForm?.formUrl) {
        return NextResponse.json({ error: 'Registration Form URL is empty.' }, { status: 400 });
      }
      const mapped = buildRegistrationFormFields(backup.registrationForm.fields || {}, {
        teamId: '[TEST]-0000',
        teamName: '[TEST] Sample Team',
        track: 'Autonomous AI',
        leaderEmail: 'test.leader@example.com',
        paymentStatus: 'free',
        paymentAmount: 0,
        paymentRef: 'TESTUTR0001',
        members: [
          {
            name: '[TEST] Leader',
            email: 'test.leader@example.com',
            phone: '9999900000',
            college: 'Sample Engineering College',
            department: 'CSE',
            year: '3',
            registerNumber: 'TEST001',
            isLeader: true,
          },
        ],
      });
      const res = await postToGoogleForm(backup.registrationForm.formUrl, mapped);
      if (!res.ok) {
        return NextResponse.json({ error: res.error || 'Google Form test failed' }, { status: 502 });
      }
      return NextResponse.json({
        success: true,
        message:
          'Test registration row sent (HTTP 200). Please open your linked Google Sheet and confirm the [TEST]-0000 row appeared.',
      });
    }

    if (data.action === 'test_log') {
      if (!backup.logsForm?.formUrl) {
        return NextResponse.json({ error: 'Activity Logs Form URL is empty.' }, { status: 400 });
      }
      const mapped = buildActivityLogFormFields(
        backup.logsForm.fields || {},
        event.name || 'HackX',
        {
          category: 'registrations',
          action: '[TEST] backup_check',
          actor: session.name || 'Admin',
          target: '[TEST]-0000',
          status: 'ok',
          details: 'Manual test log entry triggered from Admin Settings.',
        }
      );
      const res = await postToGoogleForm(backup.logsForm.formUrl, mapped);
      if (!res.ok) {
        return NextResponse.json({ error: res.error || 'Google Form log test failed' }, { status: 502 });
      }
      return NextResponse.json({
        success: true,
        message:
          'Test log row sent (HTTP 200). Please open your linked Google Sheet and confirm the [TEST] row appeared.',
      });
    }

    // Backfill existing teams in small cursor-paginated batches, skipping already-synced teams
    if (!backup.enabled || !backup.registrationForm?.enabled || !backup.registrationForm.formUrl) {
      return NextResponse.json(
        { error: 'Enable Master Backup and Registration Form Backup before running backfill.' },
        { status: 400 }
      );
    }

    const syncedRows = await db
      .select({ teamId: googleFormSync.teamId })
      .from(googleFormSync)
      .where(eq(googleFormSync.eventId, event.id));
    const syncedTeamIds = syncedRows.map((r) => r.teamId);

    const conditions = [eq(teams.eventId, event.id)];
    if (syncedTeamIds.length > 0) {
      conditions.push(notInArray(teams.teamId, syncedTeamIds));
    }
    if (data.afterTeamId) {
      conditions.push(gt(teams.teamId, data.afterTeamId));
    }

    const batchTeams = await db
      .select()
      .from(teams)
      .where(and(...conditions))
      .orderBy(asc(teams.teamId))
      .limit(data.batchSize);

    let syncedInBatch = 0;
    let failedInBatch = 0;
    let lastError: string | null = null;

    if (batchTeams.length > 0) {
      const teamRecordIds = batchTeams.map((t) => t.id);
      const allMembers = await db
        .select()
        .from(teamMembers)
        .where(inArray(teamMembers.teamRecordId, teamRecordIds))
        .orderBy(asc(teamMembers.order));

      const membersByTeam = new Map<string, typeof allMembers>();
      for (const m of allMembers) {
        const list = membersByTeam.get(m.teamRecordId) || [];
        list.push(m);
        membersByTeam.set(m.teamRecordId, list);
      }

      for (const team of batchTeams) {
        const res = await syncSingleTeamToGoogleForm(event.id, backup, {
          teamId: team.teamId,
          teamName: team.teamName,
          track: team.track,
          leaderEmail: team.leaderEmail,
          paymentStatus: team.paymentStatus,
          paymentAmount: team.paymentAmount,
          paymentRef: team.paymentRef,
          createdAt: team.createdAt,
          members: membersByTeam.get(team.id) || [],
        });
        if (res.ok) {
          syncedInBatch++;
        } else {
          failedInBatch++;
          lastError = res.error || 'Unknown error';
        }
      }
    }

    const [[totalTeamsRow], [totalSyncedRow]] = await Promise.all([
      db.select({ value: count() }).from(teams).where(eq(teams.eventId, event.id)),
      db.select({ value: count() }).from(googleFormSync).where(eq(googleFormSync.eventId, event.id)),
    ]);

    const totalTeams = Number(totalTeamsRow?.value ?? 0);
    const totalSynced = Number(totalSyncedRow?.value ?? 0);
    const nextCursor =
      batchTeams.length === data.batchSize ? batchTeams[batchTeams.length - 1].teamId : null;

    return NextResponse.json({
      success: true,
      syncedInBatch,
      failedInBatch,
      lastError,
      totalTeams,
      totalSynced,
      remaining: Math.max(0, totalTeams - totalSynced),
      nextCursor,
    });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('POST /api/admin/backup/google-form error:', error);
    return NextResponse.json({ error: 'Google Form backup action failed' }, { status: 500 });
  }
}
