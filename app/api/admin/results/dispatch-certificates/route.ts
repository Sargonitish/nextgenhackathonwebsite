import { NextRequest, NextResponse } from 'next/server';
import { and, eq, notInArray } from 'drizzle-orm';
import { db, certificates, teams, type EventResultEntry } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import {
  resolveEventForCertificateActor,
  sendCertificateEmailChunk,
  syncEligibleCertificates,
  type CertificateActor,
} from '@/lib/certificates-service';

export const dynamic = 'force-dynamic';

function buildAwardLabel(entry: EventResultEntry): string {
  const rank = (entry.rank || '').trim();
  const award = (entry.award || '').trim();
  if (rank && award && rank.toLowerCase() !== award.toLowerCase()) {
    return `${rank} - ${award}`;
  }
  return rank || award || 'Winner';
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole('admin');
    const actor: CertificateActor = {
      id: user.id,
      name: user.name,
      role: 'admin',
    };

    const body = await request.json().catch(() => ({}));
    const requestedEventId =
      typeof body?.eventId === 'string' && body.eventId.trim()
        ? body.eventId.trim()
        : null;
    const sendEmails = Boolean(body?.sendEmails);
    const batchSize =
      typeof body?.batchSize === 'number' && Number.isFinite(body.batchSize)
        ? Math.min(Math.max(Math.floor(body.batchSize), 1), 25)
        : 10;

    const event = await resolveEventForCertificateActor(requestedEventId, actor);
    const resultEntries = Array.isArray(event.content?.results?.entries)
      ? event.content.results.entries
      : [];

    if (resultEntries.length === 0) {
      return NextResponse.json(
        {
          error:
            'No result entries found for this event. Save at least one winner entry before dispatching certificates.',
        },
        { status: 400 }
      );
    }

    const syncResult = await syncEligibleCertificates(event.id);

    const eventTeams = await db
      .select({
        id: teams.id,
        teamId: teams.teamId,
        teamName: teams.teamName,
        teamNameLower: teams.teamNameLower,
      })
      .from(teams)
      .where(eq(teams.eventId, event.id));

    const byNameLower = new Map<string, (typeof eventTeams)[number]>();
    const byTeamCode = new Map<string, (typeof eventTeams)[number]>();
    const byRecordId = new Map<string, (typeof eventTeams)[number]>();

    for (const t of eventTeams) {
      byRecordId.set(t.id, t);
      if (t.teamNameLower) {
        byNameLower.set(t.teamNameLower.trim().toLowerCase(), t);
      }
      if (t.teamName) {
        byNameLower.set(t.teamName.trim().toLowerCase(), t);
      }
      if (t.teamId) {
        byTeamCode.set(t.teamId.trim().toLowerCase(), t);
      }
    }

    const teamAwardLabels = new Map<string, string[]>();
    const unmatchedWinners: string[] = [];

    for (const rawEntry of resultEntries) {
      const entry = rawEntry as EventResultEntry & { teamId?: string };
      const rawName = (entry.teamName || '').trim();
      const rawTeamId = (entry.teamId || '').trim();
      const keyName = rawName.toLowerCase();
      const keyCode = rawTeamId.toLowerCase();

      const matchedTeam =
        (keyCode && (byRecordId.get(rawTeamId) || byTeamCode.get(keyCode))) ||
        (keyName && (byNameLower.get(keyName) || byTeamCode.get(keyName))) ||
        null;

      if (!matchedTeam) {
        if (rawName) {
          unmatchedWinners.push(rawName);
        }
        continue;
      }

      const label = buildAwardLabel(entry);
      const existing = teamAwardLabels.get(matchedTeam.id) || [];
      if (!existing.includes(label)) {
        existing.push(label);
      }
      teamAwardLabels.set(matchedTeam.id, existing);
    }

    let taggedWinners = 0;
    const taggedCertIds: string[] = [];
    const now = new Date();
    const winnerTeamRecordIds = Array.from(teamAwardLabels.keys());

    if (winnerTeamRecordIds.length > 0) {
      await db
        .update(certificates)
        .set({
          awardLabel: null,
          updatedAt: now,
        })
        .where(
          and(
            eq(certificates.eventId, event.id),
            notInArray(certificates.teamRecordId, winnerTeamRecordIds)
          )
        );
    } else {
      await db
        .update(certificates)
        .set({
          awardLabel: null,
          updatedAt: now,
        })
        .where(eq(certificates.eventId, event.id));
    }

    for (const [teamRecordId, labels] of teamAwardLabels.entries()) {
      const awardLabel = labels.join(' / ').slice(0, 180);
      const updated = await db
        .update(certificates)
        .set({
          awardLabel,
          updatedAt: now,
        })
        .where(
          and(
            eq(certificates.eventId, event.id),
            eq(certificates.teamRecordId, teamRecordId)
          )
        )
        .returning({ id: certificates.id });

      taggedWinners += updated.length;
      for (const row of updated) {
        taggedCertIds.push(row.id);
      }
    }

    let emailSummary: {
      processed: number;
      sent: number;
      failed: number;
      remaining: number;
      processedIds: string[];
    } | null = null;

    if (sendEmails) {
      const ip =
        request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        request.headers.get('x-real-ip')?.trim() ||
        '';
      const summary = {
        processed: 0,
        sent: 0,
        failed: 0,
        remaining: 0,
        processedIds: [] as string[],
      };
      const chunkSize = Math.min(batchSize, 25);
      for (let i = 0; i < taggedCertIds.length; i += chunkSize) {
        const chunk = taggedCertIds.slice(i, i + chunkSize);
        const chunkResult = await sendCertificateEmailChunk(
          event.id,
          actor,
          {
            mode: 'selected',
            certificateIds: chunk,
          },
          ip
        );
        summary.processed += chunkResult.processed;
        summary.sent += chunkResult.sent;
        summary.failed += chunkResult.failed;
        summary.processedIds.push(...chunkResult.processedIds);
      }
      emailSummary = summary;
    }

    return NextResponse.json({
      success: true,
      eventId: event.id,
      syncedCount: syncResult.createdCount,
      totalIssued: syncResult.totalIssued,
      matchedWinnerTeams: teamAwardLabels.size,
      unmatchedWinners,
      taggedWinners,
      emailSummary,
    });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'EVENT_NOT_FOUND' || msg === 'NO_ACTIVE_EVENT') {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }
    if (msg === 'TEMPLATE_NOT_FOUND') {
      return NextResponse.json(
        { error: 'Certificate email template not found' },
        { status: 404 }
      );
    }
    console.error('Dispatch winner certificates error:', error);
    return NextResponse.json(
      { error: 'Failed to sync and dispatch winner certificates' },
      { status: 500 }
    );
  }
}
