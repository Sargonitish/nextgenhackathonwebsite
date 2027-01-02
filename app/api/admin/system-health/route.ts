import { NextRequest, NextResponse } from 'next/server';
import { and, count, eq, sql } from 'drizzle-orm';
import { db, events, googleFormSync, teams } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { getMailSendersStatus } from '@/lib/mailer';
import { isCloudinaryConfigured } from '@/lib/cloudinary';
import { isBetterAuthGoogleConfigured } from '@/lib/betterAuth';
import { normalizeOpsWebhookConfig, validateOpsWebhookUrl } from '@/lib/opsWebhook';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');

    const requestedEventId =
      request.nextUrl.searchParams.get('event')?.trim() ||
      request.nextUrl.searchParams.get('eventId')?.trim() ||
      '';

    const [requestedEventRows, activeEventRows, migrationResult] = await Promise.all([
      requestedEventId
        ? db.select().from(events).where(eq(events.id, requestedEventId)).limit(1)
        : Promise.resolve([]),
      db
        .select()
        .from(events)
        .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
        .limit(1),
      db
        .execute(
          sql`SELECT id, hash, created_at FROM drizzle.__drizzle_migrations ORDER BY id DESC LIMIT 1`
        )
        .catch(() => null),
    ]);

    const activeEvent = requestedEventRows[0] || activeEventRows[0] || null;

    const [mailStatus, teamCountRows, gformSyncRows] = await Promise.all([
      getMailSendersStatus(activeEvent),
      activeEvent
        ? db.select({ value: count() }).from(teams).where(eq(teams.eventId, activeEvent.id))
        : Promise.resolve([{ value: 0 }]),
      activeEvent
        ? db
            .select({ value: count() })
            .from(googleFormSync)
            .where(eq(googleFormSync.eventId, activeEvent.id))
            .catch(() => [{ value: 0 }])
        : Promise.resolve([{ value: 0 }]),
    ]);

    const registeredTeams = Number(teamCountRows[0]?.value ?? 0);
    const maxTeams = activeEvent?.settings?.maxTeams ?? null;
    const gformSyncedTeams = Number(gformSyncRows[0]?.value ?? 0);

    const migrationRow =
      migrationResult && 'rows' in migrationResult && Array.isArray(migrationResult.rows)
        ? (migrationResult.rows[0] as { id?: number; hash?: string; created_at?: string | number } | undefined)
        : undefined;

    const gformCfg = activeEvent?.settings?.googleFormBackup;
    const gformEnabled = Boolean(
      gformCfg?.enabled &&
        (gformCfg.registrationForm?.enabled || gformCfg.logsForm?.enabled)
    );

    const webhookCfg = normalizeOpsWebhookConfig(activeEvent?.settings?.opsWebhook);
    const webhookValidation = webhookCfg.webhookUrl
      ? validateOpsWebhookUrl(webhookCfg.webhookUrl)
      : { ok: false };

    const usableSenders = mailStatus.senders.filter(
      (s) => s.status === 'active' || s.status === 'standby'
    ).length;
    const brokenSenders = mailStatus.senders.filter((s) => s.status === 'broken').length;
    const totalDailyCapacity = mailStatus.senders.length * mailStatus.dailyLimit;
    const remainingQuota = Math.max(0, totalDailyCapacity - mailStatus.totalSentLast24h);

    return NextResponse.json({
      checkedAt: new Date().toISOString(),
      database: {
        connected: true,
        lastMigrationId: migrationRow?.id ?? null,
        lastMigrationHash: migrationRow?.hash ? String(migrationRow.hash).slice(0, 12) : null,
        lastMigrationAt: migrationRow?.created_at ? Number(migrationRow.created_at) : null,
      },
      event: activeEvent
        ? {
            id: activeEvent.id,
            name: activeEvent.name,
            slug: activeEvent.slug,
            registrationOpen: activeEvent.settings?.registrationOpen !== false,
            registeredTeams,
            maxTeams,
          }
        : null,
      smtp: {
        configuredCount: mailStatus.senders.length,
        usableCount: usableSenders,
        brokenCount: brokenSenders,
        sentLast24h: mailStatus.totalSentLast24h,
        totalDailyCapacity,
        remainingQuota,
        autoFailover: mailStatus.autoFailover,
      },
      googleFormBackup: {
        enabled: gformEnabled,
        syncedTeams: gformSyncedTeams,
        registrationMirror: Boolean(gformCfg?.enabled && gformCfg?.registrationForm?.enabled),
        logsMirror: Boolean(gformCfg?.enabled && gformCfg?.logsForm?.enabled),
      },
      opsWebhook: {
        enabled: Boolean(webhookCfg.enabled && webhookValidation.ok),
        provider: webhookValidation.ok ? webhookValidation.provider || null : null,
      },
      environment: {
        cloudinary: isCloudinaryConfigured(),
        googleOAuth: isBetterAuthGoogleConfigured(),
        certSecret: Boolean(process.env.CERT_VERIFY_SECRET?.trim()),
      },
    });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('GET /api/admin/system-health error:', error);
    return NextResponse.json({ error: 'Failed to read system health' }, { status: 500 });
  }
}
