import crypto from 'crypto';
import { SignJWT, jwtVerify } from 'jose';
import { z } from 'zod';
import type { EventResultEntry, JudgingConfig, JudgingCriterion } from '@/db/schema';

const JWT_SECRET_STRING =
  process.env.JWT_SECRET ||
  (process.env.NODE_ENV === 'production'
    ? (() => {
        throw new Error('FATAL: JWT_SECRET environment variable is missing in production.');
      })()
    : 'hackathon-fallback-secret-minimum-32-chars-long');
const JWT_SECRET = new TextEncoder().encode(JWT_SECRET_STRING);

export const DEFAULT_JUDGING_CRITERIA: JudgingCriterion[] = [
  {
    id: 'innovation',
    label: 'Innovation & Originality',
    description: 'Novelty of the idea and creative problem solving.',
    maxScore: 10,
    weight: 25,
  },
  {
    id: 'technical',
    label: 'Technical Execution',
    description: 'Architecture quality, working code, and engineering depth.',
    maxScore: 10,
    weight: 30,
  },
  {
    id: 'impact',
    label: 'Real-World Impact',
    description: 'Usefulness, feasibility, and alignment with the track.',
    maxScore: 10,
    weight: 25,
  },
  {
    id: 'presentation',
    label: 'Demo & Pitch Clarity',
    description: 'Live demo stability and clarity of communication.',
    maxScore: 10,
    weight: 20,
  },
];

export function normalizeJudgingConfig(raw?: Partial<JudgingConfig> | null): JudgingConfig {
  const criteria =
    Array.isArray(raw?.criteria) && raw.criteria.length > 0
      ? raw.criteria.map((c, idx) => ({
          id: (c?.id || `criterion_${idx + 1}`).trim(),
          label: (c?.label || `Criterion ${idx + 1}`).trim(),
          description: c?.description?.trim() || '',
          maxScore: Math.max(1, Math.min(100, Math.round(Number(c?.maxScore) || 10))),
          weight: Math.max(1, Math.min(1000, Math.round(Number(c?.weight) || 25))),
        }))
      : DEFAULT_JUDGING_CRITERIA;

  return {
    enabled: Boolean(raw?.enabled),
    requireSubmission:
      raw?.requireSubmission !== undefined ? Boolean(raw.requireSubmission) : true,
    requireCheckedIn:
      raw?.requireCheckedIn !== undefined ? Boolean(raw.requireCheckedIn) : true,
    signupOpen: raw?.signupOpen !== undefined ? Boolean(raw.signupOpen) : true,
    signupCode:
      typeof raw?.signupCode === 'string' && raw.signupCode.trim()
        ? raw.signupCode.trim()
        : null,
    criteria,
  };
}

export const judgingCriterionSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1, 'Criterion ID is required')
    .max(40)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Criterion ID can only contain letters, numbers, _ and -'),
  label: z.string().trim().min(2, 'Criterion label is required').max(80),
  description: z.string().trim().max(240).optional().default(''),
  maxScore: z.number().int().min(1).max(100),
  weight: z.number().int().min(1).max(1000),
});

export const judgingConfigSchema = z
  .object({
    enabled: z.boolean(),
    requireSubmission: z.boolean().default(true),
    requireCheckedIn: z.boolean().default(true),
    signupOpen: z.boolean().optional().default(true),
    signupCode: z.string().trim().max(80).nullable().optional().default(null),
    criteria: z
      .array(judgingCriterionSchema)
      .min(1, 'At least one judging criterion is required')
      .max(12, 'At most 12 judging criteria are allowed'),
  })
  .refine(
    (data) => {
      const ids = data.criteria.map((c) => c.id.toLowerCase());
      return new Set(ids).size === ids.length;
    },
    { message: 'Criterion IDs must be unique.', path: ['criteria'] }
  );

export const judgeSignupSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
    email: z.string().trim().email('Please enter a valid email address').max(160),
    organization: z.string().trim().max(120).optional().default(''),
    password: z.string().min(8, 'Password must be at least 8 characters').max(120),
    confirmPassword: z.string().optional(),
    signupCode: z.string().trim().max(80).optional().default(''),
  })
  .refine((data) => !data.confirmPassword || data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const judgeLoginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export function parseScannedTeamQr(decodedText: string): { teamId: string; token?: string } {
  const trimmed = String(decodedText || '').trim();
  if (!trimmed) return { teamId: '' };
  try {
    if (trimmed.includes('team=')) {
      const url = new URL(trimmed);
      const teamParam = url.searchParams.get('team');
      const tokenParam = url.searchParams.get('token');
      if (teamParam) {
        return {
          teamId: teamParam.trim().toUpperCase(),
          ...(tokenParam ? { token: tokenParam.trim() } : {}),
        };
      }
    }
  } catch {
    // Fall through to raw Team ID parsing
  }
  return { teamId: trimmed.toUpperCase() };
}

export const createJudgeSchema = z.object({
  name: z.string().trim().min(2, 'Judge name is required').max(100),
  email: z
    .string()
    .trim()
    .max(160)
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Invalid email address')
    .optional()
    .default(''),
  organization: z.string().trim().max(120).optional().default(''),
  assignedTracks: z.array(z.string().trim().min(1).max(120)).max(30).optional().default([]),
});

/**
 * Computes weighted score in basis points (0 .. 10000 = 0.00% .. 100.00%).
 * Validates that every criterion has a finite integer/decimal within [0, maxScore].
 */
export function computeWeightedTotalBps(
  criteria: JudgingCriterion[],
  scores: Record<string, number>
): number {
  if (!Array.isArray(criteria) || criteria.length === 0) return 0;

  let totalWeight = 0;
  let weightedSum = 0;

  for (const criterion of criteria) {
    const rawVal = Number(scores[criterion.id] ?? 0);
    const clamped = Math.max(0, Math.min(criterion.maxScore, Number.isFinite(rawVal) ? rawVal : 0));
    const ratio = clamped / criterion.maxScore;
    weightedSum += ratio * criterion.weight;
    totalWeight += criterion.weight;
  }

  if (totalWeight <= 0) return 0;
  return Math.round((weightedSum / totalWeight) * 10000);
}

export function formatBpsAsPercent(bps: number): string {
  return (Math.max(0, bps) / 100).toFixed(2);
}

export function generateJudgeToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function hashJudgeToken(token: string): string {
  return crypto.createHash('sha256').update(token.trim()).digest('hex');
}

export interface JudgeSessionPayload {
  sub: string;
  role: 'judge';
  eventId: string;
  name: string;
}

export async function signJudgeSession(payload: JudgeSessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('24h')
    .sign(JWT_SECRET);
}

export async function verifyJudgeSession(token: string): Promise<JudgeSessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    if (payload.role !== 'judge' || typeof payload.sub !== 'string' || typeof payload.eventId !== 'string') {
      return null;
    }
    return {
      sub: payload.sub,
      role: 'judge',
      eventId: payload.eventId,
      name: typeof payload.name === 'string' ? payload.name : 'Judge',
    };
  } catch {
    return null;
  }
}

export interface RankedTeamSummary {
  teamRecordId: string;
  teamId: string;
  teamName: string;
  track: string;
  college: string;
  projectTitle: string;
  judgeCount: number;
  conflictCount: number;
  averageBps: number;
  averagePercent: string;
  submittedAt: string | null;
}

export function computeRankedTeams(input: {
  teams: Array<{
    id: string;
    teamId: string;
    teamName: string;
    track: string;
    college?: string;
  }>;
  submissions: Array<{
    teamRecordId: string;
    projectTitle: string;
    submittedAt: Date | string | null;
  }>;
  scores: Array<{
    teamRecordId: string;
    weightedTotal: number;
    isConflictOfInterest: boolean;
  }>;
}): RankedTeamSummary[] {
  const subByTeam = new Map(input.submissions.map((s) => [s.teamRecordId, s]));
  const scoresByTeam = new Map<
    string,
    { sumBps: number; count: number; conflictCount: number }
  >();

  for (const s of input.scores) {
    const cur = scoresByTeam.get(s.teamRecordId) || { sumBps: 0, count: 0, conflictCount: 0 };
    if (s.isConflictOfInterest) {
      cur.conflictCount += 1;
    } else {
      cur.sumBps += Number(s.weightedTotal) || 0;
      cur.count += 1;
    }
    scoresByTeam.set(s.teamRecordId, cur);
  }

  const ranked: RankedTeamSummary[] = [];
  for (const team of input.teams) {
    const stat = scoresByTeam.get(team.id);
    if (!stat || stat.count === 0) continue;
    const sub = subByTeam.get(team.id);
    const avgBps = Math.round(stat.sumBps / stat.count);
    const subIso =
      sub?.submittedAt instanceof Date
        ? sub.submittedAt.toISOString()
        : typeof sub?.submittedAt === 'string'
          ? sub.submittedAt
          : null;

    ranked.push({
      teamRecordId: team.id,
      teamId: team.teamId,
      teamName: team.teamName,
      track: team.track,
      college: team.college || '',
      projectTitle: sub?.projectTitle || '',
      judgeCount: stat.count,
      conflictCount: stat.conflictCount,
      averageBps: avgBps,
      averagePercent: formatBpsAsPercent(avgBps),
      submittedAt: subIso,
    });
  }

  ranked.sort((a, b) => {
    if (b.averageBps !== a.averageBps) return b.averageBps - a.averageBps;
    if (b.judgeCount !== a.judgeCount) return b.judgeCount - a.judgeCount;
    const ta = a.submittedAt ? Date.parse(a.submittedAt) : Number.MAX_SAFE_INTEGER;
    const tb = b.submittedAt ? Date.parse(b.submittedAt) : Number.MAX_SAFE_INTEGER;
    if (ta !== tb) return ta - tb;
    return a.teamId.localeCompare(b.teamId);
  });

  return ranked;
}

export function rankedTeamsToResultEntries(ranked: RankedTeamSummary[]): EventResultEntry[] {
  return ranked.map((item, idx) => {
    const place = idx + 1;
    const rank =
      place === 1
        ? '1st Place'
        : place === 2
          ? '2nd Place'
          : place === 3
            ? '3rd Place'
            : `Rank #${place}`;
    const award =
      place === 1
        ? `Grand Winner (${item.averagePercent}%)`
        : place <= 3
          ? `Top ${place} (${item.averagePercent}%)`
          : `Finalist (${item.averagePercent}%)`;

    return {
      rank,
      award,
      teamName: item.teamName,
      ...(item.projectTitle ? { projectTitle: item.projectTitle } : {}),
      ...(item.track ? { track: item.track } : {}),
      ...(item.college ? { college: item.college } : {}),
    };
  });
}
