'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Lock,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Timer,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { useStudentAuth } from '@/context/StudentAuthContext';
import type { EventReviewConfig } from '@/db/schema';
import type { PublicReviewCard, ReviewAverages, ReviewAvailability } from '@/lib/reviews';

interface ViewerStatus {
  signedIn: boolean;
  emailVerified: boolean;
  isParticipant: boolean;
  alreadySubmitted: boolean;
  participantName?: string;
  teamId?: string;
  teamName?: string;
  college?: string;
  track?: string;
}

interface ReviewApiPayload {
  eventName: string;
  availability: ReviewAvailability;
  config: EventReviewConfig;
  stats: ReviewAverages;
  reviews: PublicReviewCard[];
  viewer: ViewerStatus;
}

function StarRatingInput({
  label,
  value,
  onChange,
  idPrefix,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  idPrefix: string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs font-mono">
        <span className="text-offwhite/85 uppercase tracking-wider">{label}</span>
        <span className="text-signal font-bold">{value} / 5</span>
      </div>
      <div
        role="radiogroup"
        aria-label={label}
        className="flex items-center gap-1.5"
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const active = star <= value;
          return (
            <button
              key={`${idPrefix}-${star}`}
              type="button"
              role="radio"
              aria-checked={value === star}
              aria-label={`${star} out of 5 stars for ${label}`}
              onClick={() => onChange(star)}
              className={`min-w-[40px] min-h-[40px] flex items-center justify-center border transition-colors cursor-pointer ${
                active
                  ? 'border-signal bg-signal/15 text-signal'
                  : 'border-rule bg-[#0A0B0F] text-offwhite/35 hover:border-offwhite/50 hover:text-offwhite/70'
              }`}
            >
              <Star
                className={`w-4 h-4 ${active ? 'fill-signal text-signal' : ''}`}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function StaticStars({ rating }: { rating: number }) {
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`w-3.5 h-3.5 ${
            star <= rating ? 'fill-signal text-signal' : 'text-offwhite/25'
          }`}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

export default function PublicReviewPage() {
  const { user, loading: authLoading } = useStudentAuth();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<ReviewApiPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [overallRating, setOverallRating] = useState(5);
  const [organizationRating, setOrganizationRating] = useState(5);
  const [mentorshipRating, setMentorshipRating] = useState(5);
  const [venueRating, setVenueRating] = useState(5);
  const [highlights, setHighlights] = useState('');
  const [improvements, setImprovements] = useState('');
  const [feedback, setFeedback] = useState('');
  const [allowPublic, setAllowPublic] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers: Record<string, string> = {};
      if (user?.token) {
        headers.Authorization = `Bearer ${user.token}`;
      }
      const res = await fetch('/api/public/reviews', {
        cache: 'no-store',
        credentials: 'include',
        headers,
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Failed to load reviews');
      }
      setData(json);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load review portal');
    } finally {
      setLoading(false);
    }
  }, [user?.token]);

  useEffect(() => {
    if (!authLoading) {
      loadReviews();
    }
  }, [authLoading, loadReviews]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (feedback.trim().length < 10) {
      toast.error('Please write at least 10 characters in your overall feedback.');
      return;
    }

    setSubmitting(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user?.token) {
        headers.Authorization = `Bearer ${user.token}`;
      }
      const res = await fetch('/api/public/reviews', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          overallRating,
          organizationRating,
          mentorshipRating,
          venueRating,
          highlights,
          improvements,
          feedback,
          allowPublic,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to submit review');
        return;
      }

      toast.success('Review submitted!');
      setSubmittedMessage(json.message || data?.config.thankYouMessage || 'Thank you for your feedback!');
      await loadReviews();
    } catch {
      toast.error('Network error while submitting your review');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-[#0A0B0F] text-offwhite flex items-center justify-center px-4">
        <div className="flex items-center gap-3 font-mono text-sm text-offwhite/70">
          <RefreshCw className="w-5 h-5 animate-spin text-signal" aria-hidden="true" />
          <span>Loading review portal...</span>
        </div>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="min-h-screen bg-[#0A0B0F] text-offwhite px-4 py-16">
        <div className="max-w-2xl mx-auto border border-rule bg-[#12141C] p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold">Unable to Load Review Portal</h1>
          <p className="font-mono text-xs text-offwhite/70">{error || 'Please try again later.'}</p>
          <div className="pt-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2 min-h-[44px] px-5 border border-rule text-xs font-mono uppercase tracking-wider hover:border-signal"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Back to Home
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const { eventName, availability, config, stats, reviews, viewer } = data;

  return (
    <main className="min-h-screen bg-[#0A0B0F] text-offwhite px-4 py-12 sm:py-16">
      <div className="max-w-5xl mx-auto space-y-10">
        {/* Top Bar */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-rule pb-6">
          <div className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-widest text-signal">
              {eventName} {'//'} Participant Reviews
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight">
              {config.heading}
            </h1>
            <p className="font-mono text-xs sm:text-sm text-offwhite/75 max-w-2xl leading-relaxed">
              {config.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/results"
              className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/80 hover:border-signal hover:text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2"
            >
              <Trophy className="w-4 h-4" aria-hidden="true" />
              Results
            </Link>
            <Link
              href="/certificate"
              className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/80 hover:border-signal hover:text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2"
            >
              <Award className="w-4 h-4" aria-hidden="true" />
              Certificates
            </Link>
            <Link
              href="/"
              className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/80 hover:border-signal hover:text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Home
            </Link>
          </div>
        </header>

        {/* Closed or Waiting for Hackathon End */}
        {availability !== 'open' ? (
          <section className="border border-rule bg-[#12141C] p-8 sm:p-12 text-center space-y-5">
            <div className="w-12 h-12 mx-auto border border-signal/40 bg-signal/10 flex items-center justify-center text-signal">
              {availability === 'waiting_for_end' ? (
                <Clock className="w-6 h-6" aria-hidden="true" />
              ) : (
                <Lock className="w-6 h-6" aria-hidden="true" />
              )}
            </div>
            <div className="space-y-2 max-w-lg mx-auto">
              <h2 className="font-display text-2xl font-bold">
                {availability === 'waiting_for_end'
                  ? 'Reviews Open After the Hackathon Ends'
                  : 'Review Portal Is Currently Closed'}
              </h2>
              <p className="font-mono text-xs sm:text-sm text-offwhite/70 leading-relaxed">
                {availability === 'waiting_for_end'
                  ? 'Once the hackathon sprint concludes, registered participants can sign in here to rate the event and share feedback.'
                  : 'The organizing committee has closed participant review submissions for this edition.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                href="/live"
                className="min-h-[44px] px-5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
              >
                <Timer className="w-4 h-4" aria-hidden="true" />
                Live Stage Timer
              </Link>
              <Link
                href="/results"
                className="min-h-[44px] px-5 border border-rule bg-[#161923] text-offwhite font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:border-signal"
              >
                <Trophy className="w-4 h-4" aria-hidden="true" />
                Results
              </Link>
              <Link
                href="/certificate"
                className="min-h-[44px] px-5 border border-rule bg-[#161923] text-offwhite font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:border-signal"
              >
                <Award className="w-4 h-4" aria-hidden="true" />
                Certificates
              </Link>
            </div>
          </section>
        ) : (
          <>
            {/* Submission Section */}
            {config.allowSubmissions && (
              <section className="border border-rule bg-[#12141C] p-6 sm:p-8 space-y-6">
                {submittedMessage || viewer.alreadySubmitted ? (
                  <div className="py-6 text-center space-y-4">
                    <div className="w-12 h-12 mx-auto border border-emerald-500/40 bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                      <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <h2 className="font-display text-2xl font-bold text-offwhite">
                      Review Recorded
                    </h2>
                    <p className="font-mono text-xs sm:text-sm text-offwhite/75 max-w-lg mx-auto">
                      {submittedMessage || config.thankYouMessage}
                    </p>
                  </div>
                ) : !viewer.signedIn ? (
                  <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                      <h2 className="font-display text-xl font-bold">
                        Sign in to submit your participant review
                      </h2>
                      <p className="font-mono text-xs text-offwhite/70">
                        Only verified participants registered on a team roster for {eventName} can submit one review.
                      </p>
                    </div>
                    <Link
                      href="/me"
                      className="min-h-[44px] px-5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 shrink-0 hover:opacity-90"
                    >
                      <UserCheck className="w-4 h-4" aria-hidden="true" />
                      Sign In with Google
                    </Link>
                  </div>
                ) : !viewer.emailVerified || !viewer.isParticipant ? (
                  <div className="py-4 space-y-2">
                    <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-300">
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      Participant Verification Required
                    </div>
                    <p className="font-mono text-xs sm:text-sm text-offwhite/75 leading-relaxed">
                      {!viewer.emailVerified
                        ? 'Your Google account email must be verified before submitting a review.'
                        : `Your signed-in account was not found on any registered team roster for ${eventName}. Please sign in with the email listed on your team registration.`}
                    </p>
                    <div className="pt-2">
                      <Link
                        href="/me"
                        className="inline-flex items-center gap-2 min-h-[40px] px-4 border border-rule text-xs font-mono uppercase tracking-wider hover:border-signal"
                      >
                        Check My Participant Hub
                      </Link>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-6">
                    {/* Verified Participant Banner (server-populated, read-only) */}
                    <div className="p-4 border border-signal/30 bg-signal/5 flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
                      <div className="flex items-center gap-2.5">
                        <ShieldCheck className="w-4 h-4 text-signal shrink-0" aria-hidden="true" />
                        <span>
                          Submitting as <strong className="text-offwhite">{viewer.participantName}</strong>
                          {viewer.teamName ? ` (${viewer.teamName} / ${viewer.teamId})` : ''}
                        </span>
                      </div>
                      <span className="text-offwhite/60">
                        {[viewer.college, viewer.track].filter(Boolean).join(' | ')}
                      </span>
                    </div>

                    {/* 4 Star Ratings */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      <StarRatingInput
                        idPrefix="overall"
                        label="Overall Experience"
                        value={overallRating}
                        onChange={setOverallRating}
                      />
                      <StarRatingInput
                        idPrefix="org"
                        label="Organization & Schedule"
                        value={organizationRating}
                        onChange={setOrganizationRating}
                      />
                      <StarRatingInput
                        idPrefix="mentor"
                        label="Mentorship & Judging"
                        value={mentorshipRating}
                        onChange={setMentorshipRating}
                      />
                      <StarRatingInput
                        idPrefix="venue"
                        label="Venue & Logistics"
                        value={venueRating}
                        onChange={setVenueRating}
                      />
                    </div>

                    {/* Text Prompts */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 font-mono text-xs">
                      <div className="space-y-1.5">
                        <label htmlFor="review-highlights" className="block text-offwhite/85">
                          {config.highlightsPrompt}
                        </label>
                        <textarea
                          id="review-highlights"
                          rows={3}
                          maxLength={1000}
                          value={highlights}
                          onChange={(e) => setHighlights(e.target.value)}
                          placeholder="Mentors, problem statements, atmosphere, demos..."
                          className="w-full p-3 bg-[#0A0B0F] border border-rule text-offwhite placeholder:text-offwhite/35 focus:outline-none focus:border-signal"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="review-improvements" className="block text-offwhite/85">
                          {config.improvementsPrompt}
                        </label>
                        <textarea
                          id="review-improvements"
                          rows={3}
                          maxLength={1000}
                          value={improvements}
                          onChange={(e) => setImprovements(e.target.value)}
                          placeholder="Wi-Fi, timing, workshops, check-in flow..."
                          className="w-full p-3 bg-[#0A0B0F] border border-rule text-offwhite placeholder:text-offwhite/35 focus:outline-none focus:border-signal"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5 font-mono text-xs">
                      <label htmlFor="review-feedback" className="block text-offwhite/85">
                        Overall Review / Feedback <span className="text-signal">*</span>
                      </label>
                      <textarea
                        id="review-feedback"
                        rows={4}
                        required
                        minLength={10}
                        maxLength={2000}
                        value={feedback}
                        onChange={(e) => setFeedback(e.target.value)}
                        placeholder="Share your honest review of the hackathon (minimum 10 characters)..."
                        className="w-full p-3 bg-[#0A0B0F] border border-rule text-offwhite placeholder:text-offwhite/35 focus:outline-none focus:border-signal"
                      />
                      <div className="text-[11px] text-offwhite/50 text-right">
                        {feedback.length} / 2000
                      </div>
                    </div>

                    {/* Consent Checkbox */}
                    <label className="flex items-start gap-3 p-4 border border-rule bg-[#0A0B0F] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowPublic}
                        onChange={(e) => setAllowPublic(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[#EA580C]"
                      />
                      <span className="font-mono text-xs text-offwhite/80 leading-relaxed">
                        Allow the organizing committee to display my name, team name, college, and review publicly on this page (your email address is never shown). Uncheck to keep your feedback private to organizers only.
                      </span>
                    </label>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="min-h-[46px] px-6 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      >
                        {submitting ? (
                          <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Send className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>{submitting ? 'Submitting...' : 'Submit Review'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </section>
            )}

            {/* Aggregate Rating Summary (All Participant Submissions) */}
            {stats.participantCount > 0 && (
              <section aria-label="Participant rating summary" className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="border border-signal/40 bg-[#12141C] p-4 space-y-1">
                  <div className="font-mono text-[11px] uppercase text-offwhite/60">Overall</div>
                  <div className="font-display text-3xl font-bold text-signal">{stats.overall.toFixed(1)}</div>
                  <div className="font-mono text-[11px] text-offwhite/50">
                    {stats.participantCount} {stats.participantCount === 1 ? 'participant' : 'participants'}
                  </div>
                </div>
                {[
                  { label: 'Organization', val: stats.organization },
                  { label: 'Mentorship', val: stats.mentorship },
                  { label: 'Venue', val: stats.venue },
                ].map((item) => (
                  <div key={item.label} className="border border-rule bg-[#12141C] p-4 space-y-1">
                    <div className="font-mono text-[11px] uppercase text-offwhite/60">{item.label}</div>
                    <div className="font-display text-2xl font-bold text-offwhite">{item.val.toFixed(1)}</div>
                    <div className="font-mono text-[11px] text-offwhite/45">out of 5.0</div>
                  </div>
                ))}
                <div className="border border-rule bg-[#12141C] p-4 space-y-1 col-span-2 sm:col-span-1">
                  <div className="font-mono text-[11px] uppercase text-offwhite/60">Published</div>
                  <div className="font-display text-2xl font-bold text-offwhite">{reviews.length}</div>
                  <div className="font-mono text-[11px] text-offwhite/45">consented reviews</div>
                </div>
              </section>
            )}

            {/* Public Reviews Wall */}
            {config.showPublicReviews && (
              <section className="space-y-5">
                <div className="flex items-center justify-between border-b border-rule pb-3">
                  <h2 className="font-display text-2xl font-bold flex items-center gap-2.5">
                    <MessageSquare className="w-5 h-5 text-signal" aria-hidden="true" />
                    <span>What Participants Said</span>
                  </h2>
                  <span className="font-mono text-xs text-offwhite/60">
                    {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}
                  </span>
                </div>

                {reviews.length === 0 ? (
                  <div className="border border-rule bg-[#12141C] p-8 text-center font-mono text-xs text-offwhite/60">
                    No public reviews have been published yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {reviews.map((review) => (
                      <article
                        key={review.id}
                        className={`border p-5 space-y-3.5 bg-[#12141C] ${
                          review.featured ? 'border-signal/60' : 'border-rule'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="font-display text-lg font-bold text-offwhite flex flex-wrap items-center gap-2">
                              <span>{review.participantName}</span>
                              {review.featured && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono uppercase bg-signal/15 text-signal border border-signal/40">
                                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                                  Featured
                                </span>
                              )}
                            </div>
                            <p className="font-mono text-[11px] text-offwhite/60 mt-0.5">
                              {[review.teamName, review.college, review.track]
                                .filter(Boolean)
                                .join(' | ')}
                            </p>
                          </div>
                          <StaticStars rating={review.overallRating} />
                        </div>

                        <p className="font-sans text-sm text-offwhite/90 leading-relaxed whitespace-pre-line">
                          {review.displayText}
                        </p>

                        {review.highlights && (
                          <div className="p-3 border border-rule bg-[#0A0B0F] font-mono text-[11px] text-offwhite/75">
                            <span className="text-signal uppercase tracking-wider font-bold">Highlight: </span>
                            {review.highlights}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-[10px] text-offwhite/50">
                          {review.editedByOrganisers && (
                            <span className="px-2 py-0.5 border border-rule bg-[#0A0B0F] text-offwhite/70 uppercase">
                              Edited by organisers
                            </span>
                          )}
                          {review.isManual && (
                            <span className="px-2 py-0.5 border border-amber-500/40 bg-amber-500/10 text-amber-300 uppercase">
                              Organiser-entered review
                            </span>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
