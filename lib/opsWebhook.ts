import type { OpsWebhookConfig } from '@/db/schema';
import { runInBackground } from './background';

export type OpsWebhookEventType =
  | 'teamRegistered'
  | 'paymentSubmitted'
  | 'helpTicketOpened'
  | 'lowSmtpQuota';

export interface OpsWebhookPayload {
  eventName: string;
  title: string;
  summary: string;
  fields?: Array<{ name: string; value: string }>;
  severity?: 'info' | 'success' | 'warning';
}

export const DEFAULT_OPS_WEBHOOK_CONFIG: OpsWebhookConfig = {
  enabled: false,
  webhookUrl: '',
  events: {
    teamRegistered: true,
    paymentSubmitted: true,
    helpTicketOpened: true,
    lowSmtpQuota: true,
  },
};

export function normalizeOpsWebhookConfig(
  raw?: Partial<OpsWebhookConfig> | null
): OpsWebhookConfig {
  return {
    enabled: Boolean(raw?.enabled),
    webhookUrl: typeof raw?.webhookUrl === 'string' ? raw.webhookUrl.trim() : '',
    events: {
      teamRegistered: raw?.events?.teamRegistered !== false,
      paymentSubmitted: raw?.events?.paymentSubmitted !== false,
      helpTicketOpened: raw?.events?.helpTicketOpened !== false,
      lowSmtpQuota: raw?.events?.lowSmtpQuota !== false,
    },
  };
}

export function validateOpsWebhookUrl(rawUrl: string): {
  ok: boolean;
  provider?: 'discord' | 'slack';
  normalizedUrl?: string;
  error?: string;
} {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Webhook URL is required.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Enter a valid HTTPS webhook URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Webhook URL must use HTTPS.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    (host === 'discord.com' || host === 'discordapp.com') &&
    /^\/api\/webhooks\/[0-9]+\/[A-Za-z0-9_-]+$/.test(parsed.pathname)
  ) {
    return { ok: true, provider: 'discord', normalizedUrl: parsed.toString() };
  }

  if (
    host === 'hooks.slack.com' &&
    /^\/services\/[A-Za-z0-9]+\/[A-Za-z0-9]+\/[A-Za-z0-9]+$/.test(parsed.pathname)
  ) {
    return { ok: true, provider: 'slack', normalizedUrl: parsed.toString() };
  }

  return {
    ok: false,
    error:
      'Only official Discord (https://discord.com/api/webhooks/...) or Slack (https://hooks.slack.com/services/...) webhook URLs are allowed.',
  };
}

export function formatOpsWebhookBody(
  provider: 'discord' | 'slack',
  payload: OpsWebhookPayload
): Record<string, unknown> {
  const fields = (payload.fields || []).slice(0, 8);
  const color =
    payload.severity === 'warning'
      ? 0xf59e0b
      : payload.severity === 'success'
        ? 0x10b981
        : 0xe6f000;

  if (provider === 'discord') {
    return {
      username: 'HackX Live Ops',
      embeds: [
        {
          title: `[${payload.eventName}] ${payload.title}`.slice(0, 250),
          description: payload.summary.slice(0, 1800),
          color,
          fields: fields.map((f) => ({
            name: f.name.slice(0, 100),
            value: f.value.slice(0, 500) || '-',
            inline: true,
          })),
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }

  const lines = [
    `*[${payload.eventName}] ${payload.title}*`,
    payload.summary,
    ...fields.map((f) => `- *${f.name}:* ${f.value}`),
  ];
  return {
    text: lines.join('\n').slice(0, 3000),
  };
}

export async function postOpsWebhook(
  webhookUrl: string,
  payload: OpsWebhookPayload,
  fetchFn: typeof fetch = fetch
): Promise<{ ok: boolean; status?: number; error?: string }> {
  const checked = validateOpsWebhookUrl(webhookUrl);
  if (!checked.ok || !checked.provider || !checked.normalizedUrl) {
    return { ok: false, error: checked.error || 'Invalid webhook URL' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const body = formatOpsWebhookBody(checked.provider, payload);
    const res = await fetchFn(checked.normalizedUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      redirect: 'manual',
      signal: controller.signal,
    });
    if (res.status >= 200 && res.status < 300) {
      return { ok: true, status: res.status };
    }
    return { ok: false, status: res.status, error: `Webhook returned HTTP ${res.status}` };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Network error';
    return { ok: false, error: msg };
  } finally {
    clearTimeout(timeout);
  }
}

export function dispatchOpsWebhookInBackground(
  rawConfig: Partial<OpsWebhookConfig> | null | undefined,
  eventType: OpsWebhookEventType,
  payload: OpsWebhookPayload
): void {
  const cfg = normalizeOpsWebhookConfig(rawConfig);
  if (!cfg.enabled || !cfg.webhookUrl || !cfg.events[eventType]) {
    return;
  }

  runInBackground(`ops-webhook:${eventType}`, async () => {
    const res = await postOpsWebhook(cfg.webhookUrl, payload);
    if (!res.ok) {
      console.error(`[ops-webhook:${eventType}] delivery failed: ${res.error}`);
    }
  });
}
