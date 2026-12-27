import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq, inArray, ne, or } from 'drizzle-orm';
import { db, getPoolDb, teamMembers, teams } from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';
import { resolveVerifiedStudent } from '@/lib/betterAuth';
import { GoogleTokenError } from '@/lib/googleAuth';
import { checkRateLimit } from '@/lib/rateLimit';
import { canLeaderEditRoster, rosterEditPayloadSchema } from '@/lib/tier3';

export const dynamic = 'force-dynamic';

export async function PATCH(request: NextRequest) {
  try {
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip')?.trim() ||
      '127.0.0.1';
    const rl = await checkRateLimit(`roster-edit:ip:${ip}`, 20, 10 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many edit requests. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return NextResponse.json({ error: 'No active hackathon edition found.' }, { status: 404 });
    }

    const authHeader = request.headers.get('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    let student;
    try {
      student = await resolveVerifiedStudent(bearerToken);
    } catch (err) {
      if (err instanceof GoogleTokenError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      return NextResponse.json({ error: 'Google sign-in required.' }, { status: 401 });
    }

    if (!student.emailVerified) {
      return NextResponse.json({ error: 'Your Google email must be verified.' }, { status: 403 });
    }

    const emailLower = student.email.toLowerCase().trim();
    const [team] = await db
      .select()
      .from(teams)
      .where(
        and(
          eq(teams.eventId, activeEvent.id),
          or(eq(teams.leaderGoogleId, student.googleId), eq(teams.leaderEmail, emailLower))
        )
      )
      .limit(1);

    if (!team) {
      return NextResponse.json(
        { error: 'Only the team leader can edit the team roster.' },
        { status: 403 }
      );
    }

    const policy = canLeaderEditRoster({
      allowRosterEdits: activeEvent.settings?.allowRosterEdits,
      checkedIn: team.checkedIn,
      registrationDeadline: activeEvent.settings?.registrationDeadline,
    });
    if (!policy.allowed) {
      return NextResponse.json({ error: policy.reason || 'Roster edits locked.' }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    const parsed = rosterEditPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid roster data.' },
        { status: 400 }
      );
    }

    const existingMembers = await db
      .select()
      .from(teamMembers)
      .where(eq(teamMembers.teamRecordId, team.id))
      .orderBy(asc(teamMembers.order));

    // Preserve team size for paid events so fee amount stays consistent
    if (
      activeEvent.settings?.payment?.isPaid &&
      activeEvent.settings.payment.feeMode === 'per_member' &&
      parsed.data.members.length !== existingMembers.length
    ) {
      return NextResponse.json(
        {
          error:
            'Changing team size is not allowed on per-member paid events. You can still edit details or swap members.',
        },
        { status: 400 }
      );
    }

    const minSize = activeEvent.settings?.minTeamSize ?? 2;
    const maxSize = activeEvent.settings?.maxTeamSize ?? 4;
    if (parsed.data.members.length < minSize || parsed.data.members.length > maxSize) {
      return NextResponse.json(
        { error: `Team size must be between ${minSize} and ${maxSize} members.` },
        { status: 400 }
      );
    }

    const leaderPayloadEmail = parsed.data.members[0].email.toLowerCase().trim();
    if (leaderPayloadEmail !== team.leaderEmail.toLowerCase().trim()) {
      return NextResponse.json(
        { error: 'Team Leader email cannot be changed.' },
        { status: 400 }
      );
    }

    const newEmails = parsed.data.members.map((m) => m.email.toLowerCase().trim());
    const conflicts = await db
      .select({ email: teamMembers.email })
      .from(teamMembers)
      .where(
        and(
          eq(teamMembers.eventId, activeEvent.id),
          ne(teamMembers.teamRecordId, team.id),
          inArray(teamMembers.email, newEmails)
        )
      )
      .limit(1);

    if (conflicts[0]) {
      return NextResponse.json(
        { error: `${conflicts[0].email} is already registered in another team.` },
        { status: 409 }
      );
    }

    const poolDb = getPoolDb();
    await poolDb.transaction(async (tx) => {
      await tx.delete(teamMembers).where(eq(teamMembers.teamRecordId, team.id));
      await tx.insert(teamMembers).values(
        parsed.data.members.map((m, idx) => ({
          eventId: activeEvent.id,
          teamRecordId: team.id,
          name: m.name.trim(),
          email: m.email.toLowerCase().trim(),
          phone: m.phone.trim(),
          college: m.college.trim(),
          department: m.department.trim(),
          year: m.year.trim(),
          registerNumber: m.registerNumber.trim(),
          isLeader: idx === 0,
          present: false,
          order: idx,
        }))
      );
      await tx
        .update(teams)
        .set({ updatedAt: new Date() })
        .where(eq(teams.id, team.id));
    });

    return NextResponse.json({
      success: true,
      message: 'Team roster updated successfully.',
    });
  } catch (err) {
    console.error('PATCH /api/public/me/team error:', err);
    return NextResponse.json({ error: 'Failed to update team roster' }, { status: 500 });
  }
}
