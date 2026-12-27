import { z } from 'zod';

export const TEAMMATE_SKILL_OPTIONS = [
  'Frontend',
  'Backend',
  'Full-Stack',
  'AI / ML',
  'UI / UX',
  'Mobile',
  'Hardware / IoT',
  'Cybersecurity',
  'Pitch / Product',
] as const;

export const waitlistJoinSchema = z.object({
  teamName: z.string().trim().min(3, 'Team name must be at least 3 characters').max(50),
  track: z.string().trim().min(1, 'Please select a preferred track').max(120),
  leaderName: z.string().trim().min(2, 'Leader name is required').max(100),
  leaderPhone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  college: z.string().trim().min(2, 'College name is required').max(160),
  memberCount: z.number().int().min(1).max(10),
});

export const rosterEditMemberSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Valid email is required').max(160),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Must be a valid 10-digit mobile number'),
  college: z.string().trim().min(2, 'College is required').max(160),
  department: z.string().trim().min(2, 'Department is required').max(120),
  year: z.string().trim().min(1, 'Year is required').max(20),
  registerNumber: z.string().trim().min(1, 'Register number is required').max(40),
});

export const rosterEditPayloadSchema = z
  .object({
    members: z.array(rosterEditMemberSchema).min(1).max(10),
  })
  .refine(
    (data) => {
      const emails = data.members.map((m) => m.email.toLowerCase().trim());
      return new Set(emails).size === emails.length;
    },
    { message: 'Duplicate member emails are not allowed in the same team.', path: ['members'] }
  );

export const teammatePostSchema = z.object({
  authorName: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  college: z.string().trim().min(2, 'College name is required').max(140),
  roleType: z.enum(['looking_for_team', 'looking_for_member']),
  teamName: z.string().trim().max(60).optional().default(''),
  preferredTrack: z.string().trim().max(120).optional().default(''),
  skills: z
    .array(z.string().trim().min(1).max(40))
    .min(1, 'Select or enter at least 1 skill')
    .max(8, 'At most 8 skills are allowed'),
  bio: z.string().trim().min(10, 'Write a short bio (at least 10 characters)').max(400),
  contactInfo: z
    .string()
    .trim()
    .min(3, 'Provide a contact handle (LinkedIn, Discord, email, or phone)')
    .max(120),
});

export function canLeaderEditRoster(params: {
  allowRosterEdits?: boolean;
  checkedIn: boolean;
  registrationDeadline?: string | null;
  nowMs?: number;
}): { allowed: boolean; reason?: string } {
  if (params.allowRosterEdits === false) {
    return { allowed: false, reason: 'Self-serve roster edits are disabled by organizers.' };
  }
  if (params.checkedIn) {
    return { allowed: false, reason: 'Roster is locked after desk check-in.' };
  }
  if (params.registrationDeadline) {
    const dl = Date.parse(params.registrationDeadline);
    if (Number.isFinite(dl) && (params.nowMs ?? Date.now()) > dl) {
      return { allowed: false, reason: 'Roster edits closed after the registration deadline.' };
    }
  }
  return { allowed: true };
}
