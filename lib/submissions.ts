import { z } from 'zod';
import type { SubmissionConfig } from '@/db/schema';

export type SubmissionAvailability =
  | 'open'
  | 'not_open_yet'
  | 'deadline_passed'
  | 'disabled';

export const DEFAULT_SUBMISSION_CONFIG: SubmissionConfig = {
  enabled: false,
  openAt: null,
  deadline: null,
  requireCheckedIn: true,
  allowEditsAfterFinal: false,
  publishGallery: false,
  votingOpen: false,
};

export function normalizeSubmissionConfig(
  raw?: Partial<SubmissionConfig> | null
): SubmissionConfig {
  return {
    enabled: Boolean(raw?.enabled),
    openAt: typeof raw?.openAt === 'string' && raw.openAt.trim() ? raw.openAt.trim() : null,
    deadline:
      typeof raw?.deadline === 'string' && raw.deadline.trim() ? raw.deadline.trim() : null,
    requireCheckedIn: raw?.requireCheckedIn !== undefined ? Boolean(raw.requireCheckedIn) : true,
    allowEditsAfterFinal: Boolean(raw?.allowEditsAfterFinal),
    publishGallery: Boolean(raw?.publishGallery),
    votingOpen: Boolean(raw?.votingOpen),
  };
}

export function getSubmissionAvailability(
  config: SubmissionConfig,
  nowMs: number = Date.now()
): SubmissionAvailability {
  if (!config.enabled) {
    return 'disabled';
  }
  if (config.openAt) {
    const openMs = Date.parse(config.openAt);
    if (Number.isFinite(openMs) && nowMs < openMs) {
      return 'not_open_yet';
    }
  }
  if (config.deadline) {
    const deadlineMs = Date.parse(config.deadline);
    if (Number.isFinite(deadlineMs) && nowMs > deadlineMs) {
      return 'deadline_passed';
    }
  }
  return 'open';
}

export function validateSafeHttpsUrl(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, url: '' };
  }
  if (trimmed.length > 500) {
    return { ok: false, error: 'URL cannot exceed 500 characters.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Please enter a valid URL starting with https://' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only secure https:// URLs are allowed.' };
  }
  if (!parsed.hostname || !parsed.hostname.includes('.')) {
    return { ok: false, error: 'URL must include a valid domain name.' };
  }
  return { ok: true, url: parsed.toString() };
}

const optionalHttpsUrlSchema = z
  .string()
  .trim()
  .max(500, 'URL cannot exceed 500 characters')
  .optional()
  .default('')
  .transform((val, ctx) => {
    const check = validateSafeHttpsUrl(val);
    if (!check.ok) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: check.error,
      });
      return z.NEVER;
    }
    return check.url;
  });

export const submissionConfigSchema = z
  .object({
    enabled: z.boolean(),
    openAt: z.string().nullable().optional().default(null),
    deadline: z.string().nullable().optional().default(null),
    requireCheckedIn: z.boolean().default(true),
    allowEditsAfterFinal: z.boolean().default(false),
    publishGallery: z.boolean().default(false),
    votingOpen: z.boolean().default(false),
  })
  .refine(
    (data) => {
      if (!data.openAt || !data.deadline) return true;
      const openMs = Date.parse(data.openAt);
      const deadlineMs = Date.parse(data.deadline);
      if (!Number.isFinite(openMs) || !Number.isFinite(deadlineMs)) return true;
      return openMs < deadlineMs;
    },
    {
      message: 'Submission open time must be earlier than the deadline.',
      path: ['deadline'],
    }
  );

export const projectSubmissionInputSchema = z.object({
  projectTitle: z
    .string()
    .trim()
    .min(3, 'Project title must be at least 3 characters')
    .max(140, 'Project title cannot exceed 140 characters'),
  tagline: z
    .string()
    .trim()
    .max(220, 'Tagline cannot exceed 220 characters')
    .optional()
    .default(''),
  description: z
    .string()
    .trim()
    .max(4000, 'Description cannot exceed 4000 characters')
    .optional()
    .default(''),
  repoUrl: optionalHttpsUrlSchema,
  demoUrl: optionalHttpsUrlSchema,
  videoUrl: optionalHttpsUrlSchema,
  deckUrl: optionalHttpsUrlSchema,
  techStack: z
    .array(z.string().trim().min(1).max(40))
    .max(12, 'At most 12 technologies are allowed')
    .optional()
    .default([])
    .transform((items) => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const item of items) {
        const key = item.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          out.push(item);
        }
      }
      return out;
    }),
  isFinal: z.boolean().optional().default(false),
});

export interface PublicProjectCard {
  id: string;
  teamId: string;
  teamName: string;
  track: string;
  projectTitle: string;
  tagline: string;
  description: string;
  repoUrl: string;
  demoUrl: string;
  videoUrl: string;
  deckUrl: string;
  techStack: string[];
  submittedAt: string | null;
  voteCount?: number;
}
