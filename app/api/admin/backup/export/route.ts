import { NextRequest, NextResponse } from 'next/server';
import { and, asc, desc, eq } from 'drizzle-orm';
import {
  announcements,
  certificates,
  db,
  distributionRedemptions,
  eventReviews,
  events,
  helpTickets,
  judges,
  judgeScores,
  projectSubmissions,
  projectVotes,
  teamMembers,
  teammatePosts,
  teams,
  waitlistEntries,
} from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { exportTeamsToCsv } from '@/lib/csv';
import { serializeTeamWithMembers } from '@/lib/dbHelpers';
import { pickPublicEventSettings } from '@/lib/publicEvent';
import { recordMetric } from '@/lib/metrics';

export const dynamic = 'force-dynamic';

/**
 * Super Admin one-click Full Event Backup export.
 * Exports all operational records for the active (or selected ?event=<id>) edition
 * while stripping all secrets (organizerSignupCode, SMTP/webhook URLs, password hashes, judge tokens).
 */
export async function GET(request: NextRequest) {
  const startedAt = performance.now();
  try {
    await requireRole('admin');

    const { searchParams } = new URL(request.url);
    const requestedEventId = searchParams.get('event')?.trim() || '';
    const format = (searchParams.get('format') || 'json').toLowerCase();

    const eventRows = requestedEventId
      ? await db.select().from(events).where(eq(events.id, requestedEventId)).limit(1)
      : await db
          .select()
          .from(events)
          .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
          .limit(1);

    const event = eventRows[0];
    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    const [
      teamRows,
      memberRows,
      redemptionRows,
      helpRows,
      submissionRows,
      projectVoteRows,
      judgeRows,
      scoreRows,
      certRows,
      reviewRows,
      waitlistRows,
      teammateRows,
      announcementRows,
    ] = await Promise.all([
      db.select().from(teams).where(eq(teams.eventId, event.id)).orderBy(asc(teams.teamId)),
      db
        .select()
        .from(teamMembers)
        .where(eq(teamMembers.eventId, event.id))
        .orderBy(asc(teamMembers.order)),
      db
        .select()
        .from(distributionRedemptions)
        .where(eq(distributionRedemptions.eventId, event.id))
        .orderBy(desc(distributionRedemptions.redeemedAt)),
      db
        .select()
        .from(helpTickets)
        .where(eq(helpTickets.eventId, event.id))
        .orderBy(desc(helpTickets.createdAt)),
      db
        .select()
        .from(projectSubmissions)
        .where(eq(projectSubmissions.eventId, event.id))
        .orderBy(desc(projectSubmissions.updatedAt)),
      db
        .select()
        .from(projectVotes)
        .where(eq(projectVotes.eventId, event.id))
        .orderBy(desc(projectVotes.createdAt)),
      db
        .select({
          id: judges.id,
          name: judges.name,
          email: judges.email,
          organization: judges.organization,
          assignedTracks: judges.assignedTracks,
          status: judges.status,
          active: judges.active,
          lastSeenAt: judges.lastSeenAt,
          createdAt: judges.createdAt,
        })
        .from(judges)
        .where(eq(judges.eventId, event.id)),
      db
        .select()
        .from(judgeScores)
        .where(eq(judgeScores.eventId, event.id))
        .orderBy(desc(judgeScores.updatedAt)),
      db
        .select({
          id: certificates.id,
          certId: certificates.certId,
          teamCode: certificates.teamCode,
          teamName: certificates.teamName,
          memberName: certificates.memberName,
          memberEmail: certificates.memberEmail,
          track: certificates.track,
          awardLabel: certificates.awardLabel,
          issuedAt: certificates.issuedAt,
          revoked: certificates.revoked,
          revokedAt: certificates.revokedAt,
          revokeReason: certificates.revokeReason,
          downloadCount: certificates.downloadCount,
          emailStatus: certificates.emailStatus,
        })
        .from(certificates)
        .where(eq(certificates.eventId, event.id))
        .orderBy(asc(certificates.certId)),
      db
        .select()
        .from(eventReviews)
        .where(eq(eventReviews.eventId, event.id))
        .orderBy(desc(eventReviews.createdAt)),
      db
        .select({
          id: waitlistEntries.id,
          eventId: waitlistEntries.eventId,
          teamName: waitlistEntries.teamName,
          track: waitlistEntries.track,
          leaderName: waitlistEntries.leaderName,
          leaderEmail: waitlistEntries.leaderEmail,
          leaderPhone: waitlistEntries.leaderPhone,
          college: waitlistEntries.college,
          memberCount: waitlistEntries.memberCount,
          googleId: waitlistEntries.googleId,
          status: waitlistEntries.status,
          inviteExpiresAt: waitlistEntries.inviteExpiresAt,
          createdAt: waitlistEntries.createdAt,
          updatedAt: waitlistEntries.updatedAt,
        })
        .from(waitlistEntries)
        .where(eq(waitlistEntries.eventId, event.id))
        .orderBy(asc(waitlistEntries.createdAt)),
      db
        .select()
        .from(teammatePosts)
        .where(eq(teammatePosts.eventId, event.id))
        .orderBy(desc(teammatePosts.createdAt)),
      db
        .select()
        .from(announcements)
        .where(eq(announcements.eventId, event.id))
        .orderBy(desc(announcements.createdAt)),
    ]);

    const membersByTeam = new Map<string, (typeof teamMembers.$inferSelect)[]>();
    for (const m of memberRows) {
      const list = membersByTeam.get(m.teamRecordId) || [];
      list.push(m);
      membersByTeam.set(m.teamRecordId, list);
    }

    const serializedTeams = teamRows.map((t) =>
      serializeTeamWithMembers(t, membersByTeam.get(t.id) || [])
    );

    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
    const safeSlug = (event.slug || 'hackx').replace(/[^a-zA-Z0-9_-]/g, '');

    if (format === 'csv') {
      const csv = exportTeamsToCsv(serializedTeams);
      recordMetric('hackx.backup.exported', 1, { format: 'csv', outcome: 'success' });
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${safeSlug}-teams-backup-${stamp}.csv"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const snapshot = {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      note: 'Sanitized full event backup snapshot. Admin credentials, TOTP secrets, judge token hashes, and integration secrets are excluded.',
      event: {
        id: event.id,
        name: event.name,
        slug: event.slug,
        teamIdPrefix: event.teamIdPrefix,
        branding: event.branding,
        content: event.content,
        publicSettings: pickPublicEventSettings(event.settings),
        tracks: event.tracks,
        schedule: event.schedule,
        prizes: event.prizes,
        sponsors: event.sponsors,
        faqs: event.faqs,
        certificate: event.certificate,
      },
      counts: {
        teams: serializedTeams.length,
        members: memberRows.length,
        distributionRedemptions: redemptionRows.length,
        helpTickets: helpRows.length,
        projectSubmissions: submissionRows.length,
        projectVotes: projectVoteRows.length,
        judges: judgeRows.length,
        judgeScores: scoreRows.length,
        certificates: certRows.length,
        reviews: reviewRows.length,
        waitlist: waitlistRows.length,
        teammatePosts: teammateRows.length,
        announcements: announcementRows.length,
      },
      data: {
        teams: serializedTeams.map(({ checkinToken: _omitToken, ...rest }) => rest),
        distributionRedemptions: redemptionRows,
        helpTickets: helpRows,
        projectSubmissions: submissionRows,
        projectVotes: projectVoteRows,
        judges: judgeRows,
        judgeScores: scoreRows,
        certificates: certRows,
        reviews: reviewRows,
        waitlist: waitlistRows,
        teammatePosts: teammateRows,
        announcements: announcementRows,
      },
    };

    recordMetric('hackx.backup.exported', 1, { format: 'json', outcome: 'success' });
    recordMetric('hackx.backup.duration_ms', Math.round(performance.now() - startedAt), {
      format: 'json',
    });

    return new NextResponse(JSON.stringify(snapshot, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${safeSlug}-full-backup-${stamp}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    recordMetric('hackx.backup.exported', 1, { outcome: 'error' });
    console.error('GET /api/admin/backup/export error:', error);
    return NextResponse.json({ error: 'Failed to generate event backup' }, { status: 500 });
  }
}
