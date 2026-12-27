import { z } from 'zod';
import type { DistributionCheckpoint } from '@/db/schema';

export const DEFAULT_DISTRIBUTION_CHECKPOINTS: DistributionCheckpoint[] = [
  { key: 'welcome_kit', label: 'Welcome Kit & Badges', mode: 'per_team', enabled: true },
  { key: 'day1_dinner', label: 'Day 1 Dinner', mode: 'per_member', enabled: true },
  { key: 'midnight_snacks', label: 'Midnight Snacks', mode: 'per_member', enabled: true },
  { key: 'day2_breakfast', label: 'Day 2 Breakfast', mode: 'per_member', enabled: true },
];

export function normalizeDistributionCheckpoints(
  raw?: DistributionCheckpoint[] | null
): DistributionCheckpoint[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_DISTRIBUTION_CHECKPOINTS;
  }
  const seen = new Set<string>();
  const out: DistributionCheckpoint[] = [];
  for (const item of raw) {
    const key = String(item?.key || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_');
    const label = String(item?.label || '').trim();
    if (!key || !label || seen.has(key)) continue;
    seen.add(key);
    out.push({
      key,
      label: label.slice(0, 80),
      mode: item?.mode === 'per_team' ? 'per_team' : 'per_member',
      enabled: Boolean(item?.enabled),
    });
  }
  return out.length > 0 ? out : DEFAULT_DISTRIBUTION_CHECKPOINTS;
}

export const distributionCheckpointItemSchema = z.object({
  key: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Key can only contain letters, numbers, _ and -'),
  label: z.string().trim().min(2, 'Checkpoint label is required').max(80),
  mode: z.enum(['per_team', 'per_member']),
  enabled: z.boolean(),
});

export const distributionCheckpointsSchema = z
  .array(distributionCheckpointItemSchema)
  .max(20, 'At most 20 checkpoints are allowed')
  .refine(
    (items) => {
      const keys = items.map((i) => i.key.toLowerCase());
      return new Set(keys).size === keys.length;
    },
    { message: 'Checkpoint keys must be unique.' }
  );

export function computeCheckpointEntitlement(
  checkpoint: DistributionCheckpoint,
  presentCount: number,
  memberCount: number
): { allowedCount: number; basisLabel: string } {
  if (checkpoint.mode === 'per_team') {
    return { allowedCount: 1, basisLabel: '1 per team' };
  }
  const count = presentCount > 0 ? presentCount : Math.max(1, memberCount);
  return {
    allowedCount: count,
    basisLabel: `${count} serving(s) (${presentCount > 0 ? 'present' : 'roster'} members)`,
  };
}

export const helpTicketCreateSchema = z.object({
  category: z.enum(['mentorship', 'technical', 'logistics', 'power_wifi']),
  tableNumber: z.string().trim().max(30, 'Table number is too long').optional().default(''),
  description: z
    .string()
    .trim()
    .min(5, 'Please describe what you need (at least 5 characters).')
    .max(400, 'Description cannot exceed 400 characters.'),
});

export const HELP_CATEGORY_LABELS: Record<
  'mentorship' | 'technical' | 'logistics' | 'power_wifi',
  string
> = {
  mentorship: 'Mentorship & Idea Pitch',
  technical: 'Technical / Debugging',
  power_wifi: 'Power / Wi-Fi / Hardware',
  logistics: 'Logistics / Seating / Other',
};
