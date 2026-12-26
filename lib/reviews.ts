import { z } from 'zod';
import type { EventReviewConfig } from '@/db/schema';
import { deriveEventStatus } from './eventStatus';
import type { TimerState } from './timer';

export type ReviewAvailability = 'open' | 'waiting_for_end' | 'closed';

export const DEFAULT_REVIEW_CONFIG: EventReviewConfig = {
  enabled: false,
  onlyAfterEnd: true,
  allowSubmissions: true,
  showPublicReviews: true,
  autoApprove: false,
  heading: 'Share Your Hackathon Experience',
  subtitle:
    'Your honest feedback helps us improve mentorship, tracks, judging, and venue operations for the next edition.',
  thankYouMessage:
    'Thank you for sharing your review! Your feedback has been recorded by the organizing committee.',
  highlightsPrompt: 'What did you enjoy most about the hackathon?',
  improvementsPrompt: 'What should we improve for the next edition?',
};

export function normalizeReviewConfig(
  raw?: Partial<EventReviewConfig> | null
): EventReviewConfig {
  return {
    enabled: Boolean(raw?.enabled ?? DEFAULT_REVIEW_CONFIG.enabled),
    onlyAfterEnd: raw?.onlyAfterEnd ?? DEFAULT_REVIEW_CONFIG.onlyAfterEnd,
    allowSubmissions: raw?.allowSubmissions ?? DEFAULT_REVIEW_CONFIG.allowSubmissions,
    showPublicReviews: raw?.showPublicReviews ?? DEFAULT_REVIEW_CONFIG.showPublicReviews,
    autoApprove: Boolean(raw?.autoApprove ?? DEFAULT_REVIEW_CONFIG.autoApprove),
    heading: raw?.heading?.trim() || DEFAULT_REVIEW_CONFIG.heading,
    subtitle: raw?.subtitle?.trim() || DEFAULT_REVIEW_CONFIG.subtitle,
    thankYouMessage: raw?.thankYouMessage?.trim() || DEFAULT_REVIEW_CONFIG.thankYouMessage,
    highlightsPrompt: raw?.highlightsPrompt?.trim() || DEFAULT_REVIEW_CONFIG.highlightsPrompt,
    improvementsPrompt: raw?.improvementsPrompt?.trim() || DEFAULT_REVIEW_CONFIG.improvementsPrompt,
  };
}

export function getReviewAvailability(
  event: {
    timer?: Partial<TimerState> | null;
    settings?: { registrationOpen?: boolean } | null;
    content?: { durationLabel?: string; reviewConfig?: Partial<EventReviewConfig> | null } | null;
  },
  nowMs: number = Date.now()
): ReviewAvailability {
  const cfg = normalizeReviewConfig(event.content?.reviewConfig);
  if (!cfg.enabled) return 'closed';
  if (!cfg.onlyAfterEnd) return 'open';

  const status = deriveEventStatus(
    event.timer,
    event.settings?.registrationOpen ?? true,
    nowMs,
    event.content?.durationLabel
  );
  return status.phase === 'concluded' ? 'open' : 'waiting_for_end';
}

export interface ReviewRowLike {
  id: string;
  participantName: string;
  participantEmail?: string;
  teamId: string;
  teamName: string;
  college: string;
  track: string;
  overallRating: number;
  organizationRating: number;
  mentorshipRating: number;
  venueRating: number;
  highlights: string;
  improvements: string;
  feedback: string;
  displayFeedback: string | null;
  allowPublic: boolean;
  published: boolean;
  featured: boolean;
  source: 'participant' | 'manual';
  editedAt: Date | string | null;
  createdAt: Date | string;
}

export interface PublicReviewCard {
  id: string;
  participantName: string;
  teamName: string;
  college: string;
  track: string;
  overallRating: number;
  organizationRating: number;
  mentorshipRating: number;
  venueRating: number;
  highlights: string;
  displayText: string;
  editedByOrganisers: boolean;
  isManual: boolean;
  featured: boolean;
  createdAt: string;
}

export interface ReviewAverages {
  participantCount: number;
  overall: number;
  organization: number;
  mentorship: number;
  venue: number;
}

/**
 * Strict consent enforcement: a review may NEVER appear publicly unless
 * allowPublic is true, even if an admin set published or featured.
 */
export function canDisplayReviewPublicly(
  review: Pick<ReviewRowLike, 'allowPublic' | 'published'>
): boolean {
  return Boolean(review.allowPublic && review.published);
}

/**
 * Computes rating averages over ALL participant submissions (including hidden ones),
 * excluding manual organiser-entered reviews.
 */
export function computeReviewAverages(rows: ReviewRowLike[]): ReviewAverages {
  const participantRows = rows.filter((r) => r.source === 'participant');
  const count = participantRows.length;
  if (count === 0) {
    return {
      participantCount: 0,
      overall: 0,
      organization: 0,
      mentorship: 0,
      venue: 0,
    };
  }

  let overallSum = 0;
  let orgSum = 0;
  let mentorSum = 0;
  let venueSum = 0;

  for (const r of participantRows) {
    overallSum += Number(r.overallRating) || 0;
    orgSum += Number(r.organizationRating) || 0;
    mentorSum += Number(r.mentorshipRating) || 0;
    venueSum += Number(r.venueRating) || 0;
  }

  const round1 = (n: number) => Math.round((n / count) * 10) / 10;
  return {
    participantCount: count,
    overall: round1(overallSum),
    organization: round1(orgSum),
    mentorship: round1(mentorSum),
    venue: round1(venueSum),
  };
}

/**
 * Serializes a review for the public wall, stripping participantEmail and
 * applying displayFeedback override with an explicit "Edited by organisers" flag.
 */
export function toPublicReviewCard(review: ReviewRowLike): PublicReviewCard {
  const editedText = review.displayFeedback?.trim() || '';
  return {
    id: review.id,
    participantName: review.participantName,
    teamName: review.teamName,
    college: review.college,
    track: review.track,
    overallRating: review.overallRating,
    organizationRating: review.organizationRating,
    mentorshipRating: review.mentorshipRating,
    venueRating: review.venueRating,
    highlights: review.highlights,
    displayText: editedText || review.feedback,
    editedByOrganisers: editedText.length > 0,
    isManual: review.source === 'manual',
    featured: review.featured,
    createdAt:
      review.createdAt instanceof Date
        ? review.createdAt.toISOString()
        : String(review.createdAt),
  };
}

// ----------------- Zod Validation Schemas -----------------

const ratingInt = z.number().int().min(1, 'Rating must be between 1 and 5').max(5, 'Rating must be between 1 and 5');

export const participantReviewSubmitSchema = z.object({
  overallRating: ratingInt,
  organizationRating: ratingInt,
  mentorshipRating: ratingInt,
  venueRating: ratingInt,
  highlights: z.string().trim().max(1000, 'Highlights cannot exceed 1000 characters').default(''),
  improvements: z.string().trim().max(1000, 'Improvements cannot exceed 1000 characters').default(''),
  feedback: z
    .string()
    .trim()
    .min(10, 'Please share at least 10 characters of feedback')
    .max(2000, 'Feedback cannot exceed 2000 characters'),
  allowPublic: z.boolean().default(false),
});

export const reviewConfigSchema = z.object({
  enabled: z.boolean(),
  onlyAfterEnd: z.boolean(),
  allowSubmissions: z.boolean(),
  showPublicReviews: z.boolean(),
  autoApprove: z.boolean(),
  heading: z.string().trim().min(1, 'Heading is required').max(140),
  subtitle: z.string().trim().min(1, 'Subtitle is required').max(500),
  thankYouMessage: z.string().trim().min(1, 'Thank-you message is required').max(500),
  highlightsPrompt: z.string().trim().min(1, 'Highlights prompt is required').max(200),
  improvementsPrompt: z.string().trim().min(1, 'Improvements prompt is required').max(200),
});

/**
 * Admin moderation schema: participant ratings and original text are NEVER editable.
 * Admin may only set displayFeedback (for typo/PII redaction), published, and featured.
 */
export const adminReviewPatchSchema = z.object({
  displayFeedback: z.string().trim().max(2000, 'Display feedback cannot exceed 2000 characters').nullable().optional(),
  published: z.boolean().optional(),
  featured: z.boolean().optional(),
});

export const adminManualReviewCreateSchema = z.object({
  participantName: z.string().trim().min(2, 'Participant name is required').max(100),
  participantEmail: z.string().trim().email('Valid email is required').max(160),
  teamId: z.string().trim().max(60).optional().default(''),
  teamName: z.string().trim().max(120).optional().default(''),
  college: z.string().trim().max(160).optional().default(''),
  track: z.string().trim().max(120).optional().default(''),
  overallRating: ratingInt,
  organizationRating: ratingInt,
  mentorshipRating: ratingInt,
  venueRating: ratingInt,
  highlights: z.string().trim().max(1000).optional().default(''),
  improvements: z.string().trim().max(1000).optional().default(''),
  feedback: z.string().trim().min(10, 'Feedback must be at least 10 characters').max(2000),
  allowPublic: z.boolean().default(true),
  published: z.boolean().default(true),
  featured: z.boolean().default(false),
});
