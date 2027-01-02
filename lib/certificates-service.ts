import { and, desc, eq, inArray, lt, notInArray, or, sql } from 'drizzle-orm';
import {
  db,
  certificateAuditLogs,
  certificates,
  emailTemplates,
  events,
  teamMembers,
  teams,
  type EventCertificateConfig,
} from '@/db';
import {
  allocateNextCertId,
  generateCertVerifyToken,
  isMemberEligibleForCertificate,
  normalizeCertConfig,
  normalizeEmail,
  sanitizeCsvCell,
} from './certificate';
import { ensureDefaultTemplates } from './dbHelpers';
import { scheduleActivityLogBackup } from './googleFormBackup';
import { renderEmailFromTemplate } from './emailRender';
import { sendMail } from './mailer';
import { getSiteUrl } from './siteUrl';

export interface CertificateActor {
  id: string;
  name: string;
  role: 'admin' | 'organizer';
}

export async function resolveEventForCertificateActor(
  requestedEventId: string | null | undefined,
  actor: CertificateActor
) {
  if (actor.role === 'organizer') {
    const activeRows = await db
      .select()
      .from(events)
      .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
      .limit(1);
    const active = activeRows[0];
    if (!active) {
      throw new Error('NO_ACTIVE_EVENT');
    }
    if (requestedEventId && requestedEventId !== active.id) {
      throw new Error('FORBIDDEN_EVENT');
    }
    return active;
  }

  if (requestedEventId) {
    const rows = await db
      .select()
      .from(events)
      .where(eq(events.id, requestedEventId))
      .limit(1);
    if (!rows[0]) throw new Error('EVENT_NOT_FOUND');
    return rows[0];
  }

  const activeRows = await db
    .select()
    .from(events)
    .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
    .limit(1);
  if (activeRows[0]) return activeRows[0];

  const fallbackRows = await db
    .select()
    .from(events)
    .where(eq(events.isArchived, false))
    .orderBy(desc(events.createdAt))
    .limit(1);
  if (!fallbackRows[0]) throw new Error('NO_ACTIVE_EVENT');
  return fallbackRows[0];
}

function resolveIssuedAtDate(config: EventCertificateConfig, event: typeof events.$inferSelect): Date {
  if (config.issueDate?.trim()) {
    const parsed = new Date(config.issueDate);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  if (event.timer?.scheduledStart) {
    const parsed = new Date(event.timer.scheduledStart);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

export async function syncEligibleCertificates(eventId: string) {
  const eventRows = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
  const event = eventRows[0];
  if (!event) throw new Error('EVENT_NOT_FOUND');

  const config = normalizeCertConfig(event.certificate);
  const eventTeams = await db.select().from(teams).where(eq(teams.eventId, eventId));
  const eventMembers = await db
    .select()
    .from(teamMembers)
    .where(eq(teamMembers.eventId, eventId));

  const teamMap = new Map(eventTeams.map((t) => [t.id, t]));
  const existingCerts = await db
    .select()
    .from(certificates)
    .where(eq(certificates.eventId, eventId));

  const existingByKey = new Map(
    existingCerts.map((c) => [`${c.teamRecordId}:${normalizeEmail(c.memberEmail)}`, c])
  );

  const eligibleKeys = new Set<string>();
  const issuedAt = resolveIssuedAtDate(config, event);
  let createdCount = 0;

  for (const member of eventMembers) {
    const team = teamMap.get(member.teamRecordId);
    if (!team) continue;

    const eligible = isMemberEligibleForCertificate(team, member, config.eligibility);
    if (!eligible) continue;

    const email = normalizeEmail(member.email);
    const key = `${team.id}:${email}`;
    eligibleKeys.add(key);

    if (!existingByKey.has(key)) {
      const certId = await allocateNextCertId(event.teamIdPrefix);
      const verifyToken = generateCertVerifyToken(eventId, certId, email);

      const inserted = await db
        .insert(certificates)
        .values({
          certId,
          eventId,
          teamRecordId: team.id,
          teamCode: team.teamId,
          teamName: team.teamName,
          memberId: member.id,
          memberName: member.name.trim(),
          memberEmail: email,
          track: team.track,
          verifyToken,
          issuedAt,
          revoked: false,
        })
        .onConflictDoNothing({
          target: [certificates.eventId, certificates.teamRecordId, certificates.memberEmail],
        })
        .returning();

      if (inserted[0]) {
        createdCount += 1;
        existingByKey.set(key, inserted[0]);
      }
    }
  }

  const currentlyIneligibleCertIds = existingCerts
    .filter((c) => !eligibleKeys.has(`${c.teamRecordId}:${normalizeEmail(c.memberEmail)}`))
    .map((c) => c.certId);

  return {
    createdCount,
    totalIssued: existingByKey.size,
    currentlyIneligibleCertIds,
  };
}

export async function getCertificateDashboardData(eventId: string) {
  const syncResult = await syncEligibleCertificates(eventId);
  const ineligibleSet = new Set(syncResult.currentlyIneligibleCertIds);

  const [eventRows, certRows, auditRows] = await Promise.all([
    db.select().from(events).where(eq(events.id, eventId)).limit(1),
    db
      .select()
      .from(certificates)
      .where(eq(certificates.eventId, eventId))
      .orderBy(desc(certificates.createdAt)),
    db
      .select()
      .from(certificateAuditLogs)
      .where(eq(certificateAuditLogs.eventId, eventId))
      .orderBy(desc(certificateAuditLogs.createdAt))
      .limit(50),
  ]);

  const event = eventRows[0];
  if (!event) throw new Error('EVENT_NOT_FOUND');

  await ensureDefaultTemplates(eventId);
  const tplRows = await db
    .select()
    .from(emailTemplates)
    .where(
      and(
        eq(emailTemplates.eventId, eventId),
        eq(emailTemplates.key, 'certificate-ready')
      )
    )
    .limit(1);

  const enrichedCerts = certRows.map((c) => ({
    ...c,
    currentlyIneligible: ineligibleSet.has(c.certId),
  }));

  const stats = {
    totalIssued: certRows.length,
    activeCount: certRows.filter((c) => !c.revoked).length,
    revokedCount: certRows.filter((c) => c.revoked).length,
    totalDownloads: certRows.reduce((sum, c) => sum + (c.downloadCount || 0), 0),
    uniqueDownloaded: certRows.filter((c) => (c.downloadCount || 0) > 0).length,
    emailsSent: certRows.filter((c) => c.emailStatus === 'sent').length,
    emailsFailed: certRows.filter((c) => c.emailStatus === 'failed').length,
    emailsPending: certRows.filter((c) => !c.revoked && c.emailStatus === 'not_sent').length,
    ineligibleFlagged: syncResult.currentlyIneligibleCertIds.length,
  };

  return {
    event: {
      id: event.id,
      name: event.name,
      slug: event.slug,
      teamIdPrefix: event.teamIdPrefix,
      isActive: event.isActive,
    },
    config: normalizeCertConfig(event.certificate),
    emailTemplate: tplRows[0] || null,
    certificates: enrichedCerts,
    stats,
    auditLogs: auditRows,
  };
}

export async function updateCertificateConfig(
  eventId: string,
  actor: CertificateActor,
  configPatch: Partial<EventCertificateConfig>,
  emailTemplatePatch: {
    subject?: string;
    heading?: string;
    bodyMarkdown?: string;
    footerText?: string;
  } | null,
  ip: string
) {
  const eventRows = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
  const event = eventRows[0];
  if (!event) throw new Error('EVENT_NOT_FOUND');

  const prev = normalizeCertConfig(event.certificate);
  const next: EventCertificateConfig = {
    ...prev,
    ...configPatch,
  };

  await db
    .update(events)
    .set({
      certificate: next,
      updatedAt: new Date(),
    })
    .where(eq(events.id, eventId));

  if (emailTemplatePatch && actor.role === 'admin') {
    await ensureDefaultTemplates(eventId);
    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
      updatedBy: actor.name,
    };
    if (typeof emailTemplatePatch.subject === 'string') {
      updateData.subject = emailTemplatePatch.subject;
    }
    if (typeof emailTemplatePatch.heading === 'string') {
      updateData.heading = emailTemplatePatch.heading;
    }
    if (typeof emailTemplatePatch.bodyMarkdown === 'string') {
      updateData.bodyMarkdown = emailTemplatePatch.bodyMarkdown;
    }
    if (typeof emailTemplatePatch.footerText === 'string') {
      updateData.footerText = emailTemplatePatch.footerText;
    }

    await db
      .update(emailTemplates)
      .set(updateData)
      .where(
        and(
          eq(emailTemplates.eventId, eventId),
          eq(emailTemplates.key, 'certificate-ready')
        )
      );
  }

  const templateChanged =
    typeof configPatch.templateUrl === 'string' &&
    configPatch.templateUrl !== prev.templateUrl;

  await db.insert(certificateAuditLogs).values({
    eventId,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: templateChanged ? 'cert_template_updated' : 'cert_config_updated',
    details: templateChanged
      ? 'Updated certificate template image and layout'
      : 'Updated certificate configuration',
    ip,
  });

  return next;
}

export async function revokeOrReinstateCertificate(
  eventId: string,
  certId: string,
  actor: CertificateActor,
  revoked: boolean,
  reason: string | null,
  ip: string
) {
  const updated = await db
    .update(certificates)
    .set({
      revoked,
      revokedAt: revoked ? new Date() : null,
      revokedBy: revoked ? { id: actor.id, name: actor.name, role: actor.role } : null,
      revokeReason: revoked ? (reason?.trim() || 'Revoked by staff') : null,
      updatedAt: new Date(),
    })
    .where(and(eq(certificates.eventId, eventId), eq(certificates.certId, certId)))
    .returning();

  if (!updated[0]) {
    throw new Error('CERT_NOT_FOUND');
  }

  await db.insert(certificateAuditLogs).values({
    eventId,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: revoked ? 'cert_revoked' : 'cert_reinstated',
    targetCertId: certId,
    details: revoked
      ? `Revoked ${certId}${reason ? `: ${reason.trim()}` : ''}`
      : `Reinstated ${certId}`,
    ip,
  });

  scheduleActivityLogBackup(eventId, {
    category: 'certificates',
    action: revoked ? 'cert_revoked' : 'cert_reinstated',
    actor: `${actor.role}:${actor.name}`,
    target: certId,
    status: revoked ? 'revoked' : 'active',
    details: revoked
      ? `Revoked ${certId}${reason ? `: ${reason.trim()}` : ''}`
      : `Reinstated ${certId}`,
  });

  return updated[0];
}

export async function sendCertificateEmailChunk(
  eventId: string,
  actor: CertificateActor,
  options: {
    mode: 'unsent' | 'failed' | 'selected';
    certificateIds?: string[];
    excludeIds?: string[];
    batchSize?: number;
  },
  ip: string
) {
  if (options.mode === 'selected' && (!options.certificateIds || options.certificateIds.length === 0)) {
    return { processed: 0, sent: 0, failed: 0, remaining: 0, processedIds: [] as string[] };
  }

  await syncEligibleCertificates(eventId);

  const eventRows = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
  const event = eventRows[0];
  if (!event) throw new Error('EVENT_NOT_FOUND');

  await ensureDefaultTemplates(eventId);
  const tplRows = await db
    .select()
    .from(emailTemplates)
    .where(
      and(
        eq(emailTemplates.eventId, eventId),
        eq(emailTemplates.key, 'certificate-ready')
      )
    )
    .limit(1);

  const template = tplRows[0];
  if (!template) throw new Error('TEMPLATE_NOT_FOUND');

  const batchSize =
    options.mode === 'selected'
      ? Math.min(options.certificateIds!.length, 25)
      : Math.min(Math.max(Number(options.batchSize) || 10, 1), 25);
  const staleBefore = new Date(Date.now() - 5 * 60 * 1000);
  const excludeIds = Array.from(
    new Set(
      (options.excludeIds || [])
        .map((id) => (typeof id === 'string' ? id.trim() : ''))
        .filter(Boolean)
    )
  );

  let statusFilter;
  if (options.mode === 'failed') {
    statusFilter = or(
      eq(certificates.emailStatus, 'failed'),
      and(eq(certificates.emailStatus, 'sending'), lt(certificates.emailClaimedAt, staleBefore))
    );
  } else if (options.mode === 'selected') {
    statusFilter = and(
      inArray(certificates.id, options.certificateIds!),
      or(
        eq(certificates.emailStatus, 'not_sent'),
        eq(certificates.emailStatus, 'sent'),
        eq(certificates.emailStatus, 'failed'),
        and(eq(certificates.emailStatus, 'sending'), lt(certificates.emailClaimedAt, staleBefore))
      )
    );
  } else {
    statusFilter = or(
      eq(certificates.emailStatus, 'not_sent'),
      and(eq(certificates.emailStatus, 'sending'), lt(certificates.emailClaimedAt, staleBefore))
    );
  }

  const candidates = await db
    .select({ id: certificates.id })
    .from(certificates)
    .where(
      and(
        eq(certificates.eventId, eventId),
        eq(certificates.revoked, false),
        statusFilter,
        excludeIds.length > 0 ? notInArray(certificates.id, excludeIds) : undefined
      )
    )
    .limit(batchSize);

  if (candidates.length === 0) {
    return { processed: 0, sent: 0, failed: 0, remaining: 0, processedIds: [] as string[] };
  }

  const candidateIds = candidates.map((c) => c.id);
  const claimed = await db
    .update(certificates)
    .set({
      emailStatus: 'sending',
      emailClaimedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(
        inArray(certificates.id, candidateIds),
        eq(certificates.revoked, false),
        statusFilter
      )
    )
    .returning();

  const siteUrl = getSiteUrl().replace(/\/+$/, '');
  const portalUrl = `${siteUrl}/certificate?event=${encodeURIComponent(event.slug)}`;

  let sent = 0;
  let failed = 0;

  for (const cert of claimed) {
    const rendered = renderEmailFromTemplate({
      template,
      event,
      team: {
        teamId: cert.teamCode,
        teamName: cert.teamName,
        track: cert.track,
        checkinToken: '',
        members: [{ name: cert.memberName, isLeader: true }],
      },
      recipientName: cert.memberName,
      ticketLinkOverride: portalUrl,
      siteUrl,
    });

    const res = await sendMail({
      to: cert.memberEmail,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      replyTo: event.emailSettings?.replyTo || null,
      senderName: event.emailSettings?.senderName || event.name,
      bypassEnabledCheck: true,
      dailyLimit: event.emailSettings?.dailyLimit ?? 450,
      meta: {
        eventId,
        teamId: cert.teamCode,
        templateKey: 'certificate-ready',
        triggeredBy: {
          type: 'admin',
          id: actor.id,
          name: actor.name,
        },
      },
    });

    if (res.ok) {
      sent += 1;
      await db
        .update(certificates)
        .set({
          emailStatus: 'sent',
          emailClaimedAt: null,
          emailSentAt: new Date(),
          emailSendCount: sql`${certificates.emailSendCount} + 1`,
          emailLastError: null,
          updatedAt: new Date(),
        })
        .where(eq(certificates.id, cert.id));
    } else {
      failed += 1;
      await db
        .update(certificates)
        .set({
          emailStatus: 'failed',
          emailClaimedAt: null,
          emailLastError: res.error || res.reason || 'Failed to send',
          updatedAt: new Date(),
        })
        .where(eq(certificates.id, cert.id));
    }
  }

  const processedIds = claimed.map((c) => c.id);
  const allExcludedIds = Array.from(new Set([...excludeIds, ...processedIds]));

  const remainingRows =
    options.mode === 'selected'
      ? []
      : await db
          .select({ id: certificates.id })
          .from(certificates)
          .where(
            and(
              eq(certificates.eventId, eventId),
              eq(certificates.revoked, false),
              options.mode === 'failed'
                ? eq(certificates.emailStatus, 'failed')
                : eq(certificates.emailStatus, 'not_sent'),
              options.mode === 'failed' && allExcludedIds.length > 0
                ? notInArray(certificates.id, allExcludedIds)
                : excludeIds.length > 0
                  ? notInArray(certificates.id, excludeIds)
                  : undefined
            )
          );

  await db.insert(certificateAuditLogs).values({
    eventId,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'cert_emails_sent',
    details: `Mode=${options.mode}: processed ${claimed.length}, sent ${sent}, failed ${failed}`,
    ip,
  });

  scheduleActivityLogBackup(eventId, {
    category: 'certificates',
    action: 'cert_emails_sent',
    actor: `${actor.role}:${actor.name}`,
    target: `${claimed.length} certificates`,
    status: failed > 0 ? 'partial' : 'sent',
    details: `Mode=${options.mode}: processed ${claimed.length}, sent ${sent}, failed ${failed}`,
  });

  return {
    processed: claimed.length,
    sent,
    failed,
    remaining: remainingRows.length,
    processedIds,
  };
}

export async function exportCertificatesCsv(
  eventId: string,
  actor: CertificateActor,
  ip: string
): Promise<string> {
  const rows = await db
    .select()
    .from(certificates)
    .where(eq(certificates.eventId, eventId))
    .orderBy(desc(certificates.createdAt));

  await db.insert(certificateAuditLogs).values({
    eventId,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'cert_csv_exported',
    details: `Exported ${rows.length} certificate records`,
    ip,
  });

  const headers = [
    'Certificate ID',
    'Participant Name',
    'Email',
    'Team ID',
    'Team Name',
    'Track',
    'Award Label',
    'Status',
    'Issued At',
    'Downloads',
    'Email Status',
    'Email Sent At',
  ];

  const lines = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((r) =>
      [
        r.certId,
        r.memberName,
        r.memberEmail,
        r.teamCode,
        r.teamName,
        r.track,
        r.awardLabel ?? '',
        r.revoked ? 'REVOKED' : 'ACTIVE',
        r.issuedAt ? new Date(r.issuedAt).toISOString() : '',
        r.downloadCount,
        r.emailStatus,
        r.emailSentAt ? new Date(r.emailSentAt).toISOString() : '',
      ]
        .map(sanitizeCsvCell)
        .join(',')
    ),
  ];

  return lines.join('\r\n');
}
