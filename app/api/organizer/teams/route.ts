import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Team from '@/models/Team';
import { requireRole } from '@/lib/auth';
import { getActiveEvent } from '@/lib/activeEvent';
import { toOrganizerTeamView } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const user = await requireRole('organizer');
    const organizer = user.organizerDoc;

    if (!organizer?.permissions?.viewTeams) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have permission to view teams.' },
        { status: 403 }
      );
    }

    await connectDB();
    const event = await getActiveEvent({ bypassCache: true });
    if (!event) {
      return NextResponse.json({ error: 'No active event found' }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim() || '';
    const track = searchParams.get('track')?.trim() || '';
    const status = searchParams.get('status')?.trim() || 'all'; // all | checkedIn | pending
    const paymentStatus = searchParams.get('paymentStatus')?.trim() || 'all';
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = { eventId: event._id };

    if (track && track !== 'all') {
      filter.track = track;
    }

    if (status === 'checkedIn') {
      filter.checkedIn = true;
    } else if (status === 'pending') {
      filter.checkedIn = false;
    }

    if (organizer.permissions?.managePayments && paymentStatus && paymentStatus !== 'all') {
      if (paymentStatus === 'free') {
        filter.$and = [
          ...(filter.$and || []),
          { $or: [{ paymentStatus: 'free' }, { paymentStatus: { $exists: false } }] },
        ];
      } else if (['pending', 'verified', 'rejected'].includes(paymentStatus)) {
        filter.paymentStatus = paymentStatus;
      }
    }

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const searchRegex = new RegExp(escaped, 'i');
      filter.$or = [
        { teamId: searchRegex },
        { teamName: searchRegex },
        { 'members.name': searchRegex },
        ...(organizer.permissions?.managePayments
          ? [{ paymentRef: searchRegex }, { leaderEmail: searchRegex }]
          : []),
      ];
    }

    const total = await Team.countDocuments(filter);
    const rawTeams = await Team.find(filter)
      .populate('checkedInBy', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const teams = rawTeams.map((t) =>
      toOrganizerTeamView(t, organizer.permissions)
    );

    // Aggregate per-track team and participant counts for the active event
    const trackAgg = await Team.aggregate([
      { $match: { eventId: event._id } },
      {
        $group: {
          _id: '$track',
          teamCount: { $sum: 1 },
          participantCount: { $sum: { $size: { $ifNull: ['$members', []] } } },
        },
      },
    ]);

    const aggMap = new Map<string, { teamCount: number; participantCount: number }>();
    let overallTeamsCount = 0;
    for (const row of trackAgg) {
      const key = String(row._id || '').trim();
      if (!key) continue;
      aggMap.set(key, {
        teamCount: row.teamCount || 0,
        participantCount: row.participantCount || 0,
      });
      overallTeamsCount += row.teamCount || 0;
    }

    const configuredTracks = Array.isArray(event.tracks)
      ? [...event.tracks].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      : [];

    const seenTracks = new Set<string>();
    const trackStats: { title: string; teamCount: number; participantCount: number }[] = [];

    for (const t of configuredTracks) {
      const title = t.title?.trim();
      if (!title || seenTracks.has(title)) continue;
      seenTracks.add(title);
      const counts = aggMap.get(title) || { teamCount: 0, participantCount: 0 };
      trackStats.push({
        title,
        teamCount: counts.teamCount,
        participantCount: counts.participantCount,
      });
    }

    // Include any legacy/renamed tracks present on registered teams
    aggMap.forEach((counts, title) => {
      if (!seenTracks.has(title)) {
        seenTracks.add(title);
        trackStats.push({
          title,
          teamCount: counts.teamCount,
          participantCount: counts.participantCount,
        });
      }
    });

    return NextResponse.json({
      teams,
      trackStats,
      overallTeamsCount,
      permissions: {
        checkin: Boolean(organizer.permissions?.checkin),
        viewTeams: Boolean(organizer.permissions?.viewTeams),
        viewContacts: Boolean(organizer.permissions?.viewContacts),
        managePayments: Boolean(organizer.permissions?.managePayments),
      },
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error: any) {
    if (error.message === 'UNAUTHORIZED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (error.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (error.message === 'SESSION_REVOKED') {
      return NextResponse.json({ error: 'Session revoked' }, { status: 401 });
    }
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
