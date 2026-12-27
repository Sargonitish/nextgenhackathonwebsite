import { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, events, judges } from '@/db';
import { requireRole } from './auth';
import { getActiveEvent } from './activeEvent';
import { verifyJudgeSession } from './judging';

export interface ResolvedJudgeActor {
  authMode: 'judge' | 'organizer';
  judge: typeof judges.$inferSelect;
  event: typeof events.$inferSelect;
}

export async function resolveActiveJudge(
  request: NextRequest
): Promise<
  | { ok: true; actor: ResolvedJudgeActor }
  | { ok: false; status: number; error: string }
> {
  // 1. Check dedicated judge_session cookie
  const judgeCookie = request.cookies.get('judge_session')?.value;
  if (judgeCookie) {
    const session = await verifyJudgeSession(judgeCookie);
    if (session) {
      const [judge] = await db
        .select()
        .from(judges)
        .where(eq(judges.id, session.sub))
        .limit(1);

      if (!judge) {
        return { ok: false, status: 401, error: 'Judge session no longer valid.' };
      }
      if (!judge.active || judge.status !== 'approved') {
        return { ok: false, status: 403, error: 'Judge access is pending or revoked.' };
      }

      const [event] = await db
        .select()
        .from(events)
        .where(eq(events.id, judge.eventId))
        .limit(1);
      if (!event) {
        return { ok: false, status: 404, error: 'Event edition not found.' };
      }

      return {
        ok: true,
        actor: { authMode: 'judge', judge, event },
      };
    }
  }

  // 2. Fallback: approved Organizer with judgeProjects permission
  try {
    const orgUser = await requireRole('organizer');
    const organizer = orgUser.organizerDoc;
    if (!organizer || organizer.status !== 'approved') {
      return { ok: false, status: 403, error: 'Organizer account is not approved.' };
    }
    if (!organizer.permissions?.judgeProjects) {
      return {
        ok: false,
        status: 403,
        error: 'Project judging permission has not been granted to your organizer account.',
      };
    }

    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return { ok: false, status: 404, error: 'No active hackathon edition found.' };
    }

    const [existingOrgJudge] = await db
      .select()
      .from(judges)
      .where(and(eq(judges.eventId, activeEvent.id), eq(judges.organizerId, organizer.id)))
      .limit(1);

    if (existingOrgJudge) {
      return {
        ok: true,
        actor: { authMode: 'organizer', judge: existingOrgJudge, event: activeEvent },
      };
    }

    const normalizedEmail = organizer.email.toLowerCase().trim();
    const [existingByEmail] = normalizedEmail
      ? await db
          .select()
          .from(judges)
          .where(and(eq(judges.eventId, activeEvent.id), eq(judges.email, normalizedEmail)))
          .limit(1)
      : [];

    if (existingByEmail) {
      const [linked] = await db
        .update(judges)
        .set({
          organizerId: organizer.id,
          status: 'approved',
          active: true,
          updatedAt: new Date(),
        })
        .where(eq(judges.id, existingByEmail.id))
        .returning();

      return {
        ok: true,
        actor: { authMode: 'organizer', judge: linked || existingByEmail, event: activeEvent },
      };
    }

    const [provisioned] = await db
      .insert(judges)
      .values({
        eventId: activeEvent.id,
        organizerId: organizer.id,
        name: organizer.name,
        email: normalizedEmail,
        organization: `${organizer.college} (Organizer)`,
        assignedTracks: [],
        tokenHash: null,
        passwordHash: null,
        status: 'approved',
        active: true,
      })
      .returning();

    return {
      ok: true,
      actor: { authMode: 'organizer', judge: provisioned, event: activeEvent },
    };
  } catch {
    return { ok: false, status: 401, error: 'Judge authentication required.' };
  }
}
