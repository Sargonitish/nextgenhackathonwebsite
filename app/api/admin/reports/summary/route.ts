import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import {
  certificates,
  db,
  distributionRedemptions,
  eventReviews,
  events,
  helpTickets,
  judgeScores,
  projectSubmissions,
  teamMembers,
  teams,
} from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { normalizeDistributionCheckpoints } from '@/lib/venueOps';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');

    const { searchParams } = new URL(request.url);
    const eventId = searchParams.get('event');

    const eventRows = eventId
      ? await db.select().from(events).where(eq(events.id, eventId)).limit(1)
      : await db
          .select()
          .from(events)
          .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
          .limit(1);

    const event = eventRows[0];
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const [
      teamRows,
      memberRows,
      submissionRows,
      scoreRows,
      redemptionRows,
      ticketRows,
      certRows,
      reviewRows,
    ] = await Promise.all([
      db
        .select({
          id: teams.id,
          track: teams.track,
          checkedIn: teams.checkedIn,
          paymentStatus: teams.paymentStatus,
          paymentAmount: teams.paymentAmount,
        })
        .from(teams)
        .where(eq(teams.eventId, event.id)),
      db
        .select({
          teamRecordId: teamMembers.teamRecordId,
          college: teamMembers.college,
          isLeader: teamMembers.isLeader,
          present: teamMembers.present,
        })
        .from(teamMembers)
        .where(eq(teamMembers.eventId, event.id)),
      db
        .select({
          teamRecordId: projectSubmissions.teamRecordId,
          track: projectSubmissions.track,
        })
        .from(projectSubmissions)
        .where(eq(projectSubmissions.eventId, event.id)),
      db
        .select({
          teamRecordId: judgeScores.teamRecordId,
        })
        .from(judgeScores)
        .where(
          and(
            eq(judgeScores.eventId, event.id),
            eq(judgeScores.isConflictOfInterest, false)
          )
        ),
      db
        .select({
          checkpointKey: distributionRedemptions.checkpointKey,
          redeemedCount: distributionRedemptions.redeemedCount,
        })
        .from(distributionRedemptions)
        .where(eq(distributionRedemptions.eventId, event.id)),
      db
        .select({
          status: helpTickets.status,
        })
        .from(helpTickets)
        .where(eq(helpTickets.eventId, event.id)),
      db
        .select({
          revoked: certificates.revoked,
          downloadCount: certificates.downloadCount,
        })
        .from(certificates)
        .where(eq(certificates.eventId, event.id)),
      db
        .select({
          overallRating: eventReviews.overallRating,
          organizationRating: eventReviews.organizationRating,
          mentorshipRating: eventReviews.mentorshipRating,
          venueRating: eventReviews.venueRating,
          source: eventReviews.source,
        })
        .from(eventReviews)
        .where(eq(eventReviews.eventId, event.id)),
    ]);

    const submittedTeamIds = new Set(submissionRows.map((s) => s.teamRecordId));
    const judgedTeamIds = new Set(scoreRows.map((s) => s.teamRecordId));

    // Funnel & Payment Summary
    let verifiedCount = 0;
    let pendingPaymentCount = 0;
    let rejectedPaymentCount = 0;
    let freePaymentCount = 0;
    let totalRevenueInr = 0;
    let verifiedOrFreeCount = 0;
    let checkedInCount = 0;

    const trackMap = new Map<
      string,
      { track: string; registered: number; checkedIn: number; submitted: number }
    >();

    for (const configuredTrack of event.tracks || []) {
      const title = (configuredTrack.title || '').trim();
      if (title && !trackMap.has(title)) {
        trackMap.set(title, { track: title, registered: 0, checkedIn: 0, submitted: 0 });
      }
    }

    for (const team of teamRows) {
      if (team.checkedIn) checkedInCount += 1;

      if (team.paymentStatus === 'verified') {
        verifiedCount += 1;
        verifiedOrFreeCount += 1;
        totalRevenueInr += Number(team.paymentAmount || 0);
      } else if (team.paymentStatus === 'free') {
        freePaymentCount += 1;
        verifiedOrFreeCount += 1;
      } else if (team.paymentStatus === 'pending') {
        pendingPaymentCount += 1;
      } else if (team.paymentStatus === 'rejected') {
        rejectedPaymentCount += 1;
      }

      const trackTitle = (team.track || 'Unassigned').trim() || 'Unassigned';
      const entry = trackMap.get(trackTitle) ?? {
        track: trackTitle,
        registered: 0,
        checkedIn: 0,
        submitted: 0,
      };
      entry.registered += 1;
      if (team.checkedIn) entry.checkedIn += 1;
      if (submittedTeamIds.has(team.id)) entry.submitted += 1;
      trackMap.set(trackTitle, entry);
    }

    const trackBreakdown = Array.from(trackMap.values()).sort(
      (a, b) => b.registered - a.registered
    );

    // Members & Top Colleges
    let totalMembers = 0;
    let presentMembers = 0;
    const collegeStats = new Map<string, { teams: number; participants: number }>();

    for (const member of memberRows) {
      totalMembers += 1;
      if (member.present) presentMembers += 1;
      const collegeName = (member.college || '').trim();
      if (!collegeName) continue;
      const prev = collegeStats.get(collegeName) ?? { teams: 0, participants: 0 };
      prev.participants += 1;
      if (member.isLeader) {
        prev.teams += 1;
      }
      collegeStats.set(collegeName, prev);
    }

    const topColleges = Array.from(collegeStats.entries())
      .map(([college, counts]) => ({
        college,
        teamCount: counts.teams,
        participantCount: counts.participants,
      }))
      .sort((a, b) => b.teamCount - a.teamCount || b.participantCount - a.participantCount)
      .slice(0, 12);

    // Distribution Summary by Checkpoint
    const configuredCheckpoints = normalizeDistributionCheckpoints(
      event.settings?.distributionCheckpoints
    );
    const checkpointAgg = new Map<string, { teamsRedeemed: number; totalServings: number }>();
    for (const row of redemptionRows) {
      const prev = checkpointAgg.get(row.checkpointKey) ?? {
        teamsRedeemed: 0,
        totalServings: 0,
      };
      prev.teamsRedeemed += 1;
      prev.totalServings += Number(row.redeemedCount || 0);
      checkpointAgg.set(row.checkpointKey, prev);
    }

    const seenCheckpointKeys = new Set<string>();
    const distributionSummary = configuredCheckpoints.map((cp) => {
      seenCheckpointKeys.add(cp.key);
      const agg = checkpointAgg.get(cp.key) ?? { teamsRedeemed: 0, totalServings: 0 };
      return {
        key: cp.key,
        label: cp.label,
        mode: cp.mode,
        teamsRedeemed: agg.teamsRedeemed,
        totalServings: agg.totalServings,
      };
    });

    for (const [key, agg] of Array.from(checkpointAgg.entries())) {
      if (seenCheckpointKeys.has(key)) continue;
      distributionSummary.push({
        key,
        label: key,
        mode: 'per_team',
        teamsRedeemed: agg.teamsRedeemed,
        totalServings: agg.totalServings,
      });
    }

    // Help Tickets
    let ticketsResolved = 0;
    let ticketsOpen = 0;
    let ticketsClaimed = 0;
    for (const ticket of ticketRows) {
      if (ticket.status === 'resolved') ticketsResolved += 1;
      else if (ticket.status === 'claimed') ticketsClaimed += 1;
      else ticketsOpen += 1;
    }

    // Certificates
    let certsIssued = 0;
    let certsDownloaded = 0;
    let certsTotalDownloads = 0;
    let certsRevoked = 0;
    for (const cert of certRows) {
      if (cert.revoked) {
        certsRevoked += 1;
        continue;
      }
      certsIssued += 1;
      const dl = Number(cert.downloadCount || 0);
      certsTotalDownloads += dl;
      if (dl > 0) certsDownloaded += 1;
    }

    // Reviews (participant reviews only for unbiased averages, matching lib/reviews.ts)
    const participantReviews = reviewRows.filter((r) => r.source !== 'manual');
    const reviewCount = participantReviews.length;
    const avg = (picker: (r: (typeof participantReviews)[number]) => number) => {
      if (reviewCount === 0) return 0;
      const sum = participantReviews.reduce((acc, r) => acc + Number(picker(r) || 0), 0);
      return Number((sum / reviewCount).toFixed(2));
    };

    const winners = Array.isArray(event.content?.results?.entries)
      ? event.content.results.entries.map((entry) => ({
          rank: entry.rank || '',
          award: entry.award || '',
          teamName: entry.teamName || '',
          projectTitle: entry.projectTitle || '',
          track: entry.track || '',
          college: entry.college || '',
          prize: entry.prize || '',
        }))
      : [];

    return NextResponse.json({
      eventId: event.id,
      eventName: event.name,
      eventSlug: event.slug,
      venueName: event.content?.venueName || '',
      generatedAt: new Date().toISOString(),
      totalMembers,
      presentMembers,
      funnel: {
        registered: teamRows.length,
        verified: verifiedOrFreeCount,
        checkedIn: checkedInCount,
        submitted: submittedTeamIds.size,
        judged: judgedTeamIds.size,
      },
      trackBreakdown,
      topColleges,
      paymentSummary: {
        isPaid: Boolean(event.settings?.payment?.isPaid),
        verifiedCount,
        pendingCount: pendingPaymentCount,
        rejectedCount: rejectedPaymentCount,
        freeCount: freePaymentCount,
        totalRevenueInr,
      },
      distributionSummary,
      helpTickets: {
        total: ticketRows.length,
        resolved: ticketsResolved,
        open: ticketsOpen,
        claimed: ticketsClaimed,
      },
      certificates: {
        issued: certsIssued,
        downloaded: certsDownloaded,
        totalDownloads: certsTotalDownloads,
        revoked: certsRevoked,
      },
      reviews: {
        count: reviewCount,
        averageOverallRating: avg((r) => r.overallRating),
        averageOrganizationRating: avg((r) => r.organizationRating),
        averageMentorshipRating: avg((r) => r.mentorshipRating),
        averageVenueRating: avg((r) => r.venueRating),
      },
      winners,
    });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('Admin Executive Summary Report Error:', error);
    return NextResponse.json(
      { error: 'Failed to generate executive summary report' },
      { status: 500 }
    );
  }
}
