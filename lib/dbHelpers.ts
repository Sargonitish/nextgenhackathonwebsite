import { and, eq, gte, sql } from 'drizzle-orm';
import {
  db,
  counters,
  emailLogs,
  emailTemplates,
  type EmailTemplateSections,
  type teamMembers,
  type teams,
} from '@/db';
import { getIstDayBounds } from './istTime';

export type EmailTemplateKey =
  | 'confirmation'
  | 'reminder'
  | 'waitlist'
  | 'update'
  | 'custom'
  | 'certificate-ready';

export function withId<T extends { id: string }>(row: T): T & { _id: string } {
  return { ...row, _id: row.id };
}

export function withIdNullable<T extends { id: string }>(row: T | null | undefined): (T & { _id: string }) | null {
  return row ? { ...row, _id: row.id } : null;
}

export function withIds<T extends { id: string }>(rows: T[]): (T & { _id: string })[] {
  return rows.map((row) => ({ ...row, _id: row.id }));
}

export function serializeTeamWithMembers(
  team: typeof teams.$inferSelect,
  members: (typeof teamMembers.$inferSelect)[]
) {
  const sortedMembers = [...members].sort((a, b) => a.order - b.order);
  return {
    ...team,
    _id: team.id,
    members: sortedMembers.map((m) => ({
      ...m,
      _id: m.id,
    })),
  };
}

export async function nextSequence(counterId: string): Promise<number> {
  const rows = await db
    .insert(counters)
    .values({ id: counterId, seq: 1 })
    .onConflictDoUpdate({
      target: counters.id,
      set: { seq: sql`${counters.seq} + 1` },
    })
    .returning({ seq: counters.seq });
  return rows[0]?.seq ?? 1;
}

export function getMidnightIstDate(): Date {
  return getIstDayBounds().startUtc;
}

export async function getTodaySentCount(eventId?: string | null): Promise<number> {
  const since = getMidnightIstDate();
  const conditions = [eq(emailLogs.status, 'sent'), gte(emailLogs.createdAt, since)];
  if (eventId) {
    conditions.push(eq(emailLogs.eventId, String(eventId)));
  }

  const rows = await db
    .select({ to: emailLogs.to })
    .from(emailLogs)
    .where(and(...conditions));

  return rows.reduce((sum, r) => sum + (Array.isArray(r.to) ? r.to.length : 0), 0);
}

export interface DefaultTemplateSeed {
  key: EmailTemplateKey;
  name: string;
  subject: string;
  heading: string;
  bodyMarkdown: string;
  footerText: string;
  rulesNoteMarkdown: string;
  sections: EmailTemplateSections;
}

export const DEFAULT_EMAIL_TEMPLATES: Record<EmailTemplateKey, DefaultTemplateSeed> = {
  confirmation: {
    key: 'confirmation',
    name: 'Registration Confirmation & QR Ticket',
    subject: '[{{eventName}}] Registration Confirmed: {{teamName}} ({{teamId}})',
    heading: 'Your Team Is Confirmed for {{eventName}}',
    bodyMarkdown:
      'Hi {{memberName}},\n\nYour team **{{teamName}}** (`{{teamId}}`) is officially registered for **{{eventName}}**.\n\nKeep your QR ticket below handy at the check-in desk on event morning.',
    footerText: 'Questions? Reply directly to this email.',
    rulesNoteMarkdown:
      '- Bring your college ID card along with this QR pass.\n- All code and prototypes must be built during the 24-hour sprint.',
    sections: {
      members: true,
      track: true,
      venue: true,
      date: true,
      qr: true,
      ticketLink: true,
      rulesNote: true,
    },
  },
  reminder: {
    key: 'reminder',
    name: 'Event Day Reminder',
    subject: '[{{eventName}}] Reminder: Doors Open Soon for {{teamName}}',
    heading: 'Get Ready for {{eventName}}!',
    bodyMarkdown:
      'Hi {{memberName}},\n\nWe are excited to welcome **{{teamName}}** (`{{teamId}}`) to **{{eventName}}**.\n\nPlease arrive early for check-in, breakfast, and badge pickup.',
    footerText: 'See you at the arena!',
    rulesNoteMarkdown: '- Carry your laptops, chargers, and college IDs.',
    sections: {
      members: true,
      track: true,
      venue: true,
      date: true,
      qr: true,
      ticketLink: true,
      rulesNote: true,
    },
  },
  waitlist: {
    key: 'waitlist',
    name: 'Waitlist / Status Update',
    subject: '[{{eventName}}] Registration Status Update for {{teamName}}',
    heading: 'Waitlist Update: {{teamName}}',
    bodyMarkdown:
      'Hi {{memberName}},\n\nThank you for registering **{{teamName}}** (`{{teamId}}`) for **{{eventName}}**.\n\nYour team is currently on our priority waitlist. We will notify you immediately if a slot opens up.',
    footerText: 'Thank you for your patience.',
    rulesNoteMarkdown: '',
    sections: {
      members: true,
      track: true,
      venue: true,
      date: true,
      qr: false,
      ticketLink: true,
      rulesNote: false,
    },
  },
  update: {
    key: 'update',
    name: 'Important Event Update',
    subject: '[{{eventName}}] Important Update for {{teamName}}',
    heading: 'Important Announcement: {{eventName}}',
    bodyMarkdown:
      'Hi {{memberName}},\n\nHere is an important update regarding **{{eventName}}** for team **{{teamName}}** (`{{teamId}}`).\n\nPlease review the schedule and venue details below.',
    footerText: 'Stay tuned for live updates at the venue.',
    rulesNoteMarkdown: '',
    sections: {
      members: false,
      track: true,
      venue: true,
      date: true,
      qr: false,
      ticketLink: true,
      rulesNote: false,
    },
  },
  custom: {
    key: 'custom',
    name: 'Custom Broadcast',
    subject: '[{{eventName}}] Message for {{teamName}}',
    heading: 'Hello from {{eventName}}',
    bodyMarkdown:
      'Hi {{memberName}},\n\nWrite your custom announcement here for **{{teamName}}** (`{{teamId}}`).',
    footerText: '',
    rulesNoteMarkdown: '',
    sections: {
      members: false,
      track: true,
      venue: false,
      date: false,
      qr: false,
      ticketLink: true,
      rulesNote: false,
    },
  },
  'certificate-ready': {
    key: 'certificate-ready',
    name: 'Certificate Ready Notification',
    subject: '[{{eventName}}] Your Certificate is Ready: {{memberName}}',
    heading: 'Your Certificate for {{eventName}} is Ready',
    bodyMarkdown:
      'Hi {{memberName}},\n\nThank you for participating with team **{{teamName}}** in **{{eventName}}**.\n\nYour verified certificate is now ready to preview and download as PNG or PDF on the certificate portal:\n\n[Open Certificate Portal]({{ticketLink}})\n\nVerify using your registered Google account or your email + Team ID.',
    footerText: 'Issued by the {{eventName}} Organizing Committee.',
    rulesNoteMarkdown: '',
    sections: {
      members: false,
      track: true,
      venue: false,
      date: true,
      qr: false,
      ticketLink: false,
      rulesNote: false,
    },
  },
};

export async function ensureDefaultTemplates(eventId: string) {
  const keys = Object.keys(DEFAULT_EMAIL_TEMPLATES) as EmailTemplateKey[];
  for (const key of keys) {
    const def = DEFAULT_EMAIL_TEMPLATES[key];
    await db
      .insert(emailTemplates)
      .values({
        eventId,
        key: def.key,
        name: def.name,
        subject: def.subject,
        heading: def.heading,
        bodyMarkdown: def.bodyMarkdown,
        footerText: def.footerText,
        bannerImageUrl: null,
        sections: def.sections,
        rulesNoteMarkdown: def.rulesNoteMarkdown,
        version: 1,
        history: [],
        updatedBy: 'system',
      })
      .onConflictDoNothing({
        target: [emailTemplates.eventId, emailTemplates.key],
      });
  }
}

/**
 * Unwraps Drizzle ORM v0.45+ DrizzleQueryError wrappers so callers can read
 * the underlying PostgreSQL error code (e.g. '23505'), constraint, and detail.
 */
export function unwrapPgError(err: any): {
  code?: string;
  constraint?: string;
  detail?: string;
  message?: string;
} {
  let cursor = err;
  for (let depth = 0; depth < 3 && cursor; depth++) {
    if (typeof cursor?.code === 'string') {
      return cursor;
    }
    cursor = cursor?.cause;
  }
  return err || {};
}
