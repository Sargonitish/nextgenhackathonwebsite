import { z } from 'zod';
import type { GoogleFormBackupConfig } from '@/db/schema';

export type BackupLogCategory =
  | 'registrations'
  | 'payments'
  | 'checkins'
  | 'logins'
  | 'emails'
  | 'certificates'
  | 'reviews';

export const DEFAULT_GOOGLE_FORM_BACKUP: GoogleFormBackupConfig = {
  enabled: false,
  registrationForm: {
    enabled: false,
    formUrl: '',
    fields: {},
  },
  logsForm: {
    enabled: false,
    formUrl: '',
    categories: {
      registrations: true,
      payments: true,
      checkins: true,
      logins: true,
      emails: false,
      certificates: true,
      reviews: true,
    },
    fields: {},
  },
};

export interface UrlValidationResult {
  ok: boolean;
  formResponseUrl?: string;
  error?: string;
}

/**
 * Strictly validates and normalizes a Google Form URL to its /formResponse endpoint.
 * - Requires https: and exact hostname docs.google.com
 * - Rejects /edit URLs with a clear error because their ID differs from the public form ID
 * - Requires /forms/d/e/<publicId>/(viewform|formResponse)
 */
export function normalizeGoogleFormActionUrl(rawUrl: string): UrlValidationResult {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Google Form URL is required.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error: 'Invalid URL format. Paste a full https://docs.google.com/forms/... link.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Google Form URL must use HTTPS.' };
  }

  if (parsed.hostname !== 'docs.google.com') {
    return { ok: false, error: 'URL hostname must be exactly docs.google.com.' };
  }

  if (/\/edit(\/|$)/i.test(parsed.pathname)) {
    return {
      ok: false,
      error:
        'Editor (/edit) links cannot be used because their ID differs from the public form ID. Open the form, click Send or "Get pre-filled link", and paste the /forms/d/e/.../viewform link instead.',
    };
  }

  const match = parsed.pathname.match(
    /^\/forms(?:\/u\/\d+)?\/d\/e\/([A-Za-z0-9_-]{10,})\/(viewform|formResponse)\/?$/
  );
  if (!match) {
    return {
      ok: false,
      error:
        'URL must match https://docs.google.com/forms/d/e/<public-form-id>/viewform (or /formResponse).',
    };
  }

  return {
    ok: true,
    formResponseUrl: `https://docs.google.com/forms/d/e/${match[1]}/formResponse`,
  };
}

export interface ParsedPrefilledForm {
  ok: boolean;
  formResponseUrl?: string;
  entries?: Array<{ entryId: string; sampleValue: string }>;
  error?: string;
}

/**
 * Extracts the normalized /formResponse URL and all `entry.<digits>` query parameters
 * from a Google Forms "Get pre-filled link" URL.
 */
export function parsePrefilledGoogleFormUrl(rawUrl: string): ParsedPrefilledForm {
  const norm = normalizeGoogleFormActionUrl(rawUrl);
  if (!norm.ok || !norm.formResponseUrl) {
    return { ok: false, error: norm.error };
  }

  const parsed = new URL(rawUrl.trim());
  const entries: Array<{ entryId: string; sampleValue: string }> = [];
  const seen = new Set<string>();

  parsed.searchParams.forEach((value, key) => {
    if (/^entry\.\d+$/.test(key) && !seen.has(key)) {
      seen.add(key);
      entries.push({ entryId: key, sampleValue: value.trim() });
    }
  });

  return {
    ok: true,
    formResponseUrl: norm.formResponseUrl,
    entries,
  };
}

const entryIdSchema = z
  .string()
  .trim()
  .refine((v) => v === '' || /^entry\.\d+$/.test(v), {
    message: 'Field ID must look like entry.123456789',
  })
  .optional();

export const googleFormBackupSchema = z.object({
  enabled: z.boolean(),
  registrationForm: z.object({
    enabled: z.boolean(),
    formUrl: z.string().trim().max(500).default(''),
    fields: z.object({
      teamId: entryIdSchema,
      teamName: entryIdSchema,
      track: entryIdSchema,
      leaderName: entryIdSchema,
      leaderEmail: entryIdSchema,
      leaderPhone: entryIdSchema,
      college: entryIdSchema,
      memberCount: entryIdSchema,
      membersSummary: entryIdSchema,
      paymentStatus: entryIdSchema,
      paymentAmount: entryIdSchema,
      paymentRef: entryIdSchema,
      registeredAt: entryIdSchema,
      rawJson: entryIdSchema,
    }),
  }),
  logsForm: z.object({
    enabled: z.boolean(),
    formUrl: z.string().trim().max(500).default(''),
    categories: z.object({
      registrations: z.boolean(),
      payments: z.boolean(),
      checkins: z.boolean(),
      logins: z.boolean(),
      emails: z.boolean(),
      certificates: z.boolean(),
      reviews: z.boolean(),
    }),
    fields: z.object({
      timestamp: entryIdSchema,
      eventName: entryIdSchema,
      category: entryIdSchema,
      action: entryIdSchema,
      actor: entryIdSchema,
      target: entryIdSchema,
      status: entryIdSchema,
      details: entryIdSchema,
    }),
  }),
});
