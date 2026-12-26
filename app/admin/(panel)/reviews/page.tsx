'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type { EventReviewConfig } from '@/db/schema';
import type { ReviewAverages, ReviewAvailability } from '@/lib/reviews';
import SelectDropdown from '@/components/shared/SelectDropdown';

interface AdminReviewItem {
  id: string;
  eventId: string;
  participantName: string;
  participantEmail: string;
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
  editedAt: string | null;
  createdAt: string;
}

export default function AdminReviewsPage() {
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event') || '';

  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [eventMeta, setEventMeta] = useState<{ id: string; name: string } | null>(null);
  const [availability, setAvailability] = useState<ReviewAvailability>('closed');
  const [stats, setStats] = useState<ReviewAverages>({
    participantCount: 0,
    overall: 0,
    organization: 0,
    mentorship: 0,
    venue: 0,
  });
  const [reviews, setReviews] = useState<AdminReviewItem[]>([]);

  // Config form state
  const [config, setConfig] = useState<EventReviewConfig>({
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
  });

  // Filtering
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('all');

  // Edit displayFeedback modal
  const [editingReview, setEditingReview] = useState<AdminReviewItem | null>(null);
  const [editDisplayText, setEditDisplayText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Manual review modal
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualSaving, setManualSaving] = useState(false);
  const [manualForm, setManualForm] = useState({
    participantName: '',
    participantEmail: '',
    teamId: '',
    teamName: '',
    college: '',
    track: '',
    overallRating: 5,
    organizationRating: 5,
    mentorshipRating: 5,
    venueRating: 5,
    highlights: '',
    improvements: '',
    feedback: '',
    allowPublic: true,
    published: true,
    featured: false,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const url = eventId
        ? `/api/admin/reviews?event=${encodeURIComponent(eventId)}`
        : '/api/admin/reviews';
      const res = await fetch(url, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Failed to load reviews');
      }
      setEventMeta(json.event);
      setAvailability(json.availability);
      setConfig(json.config);
      setStats(json.stats);
      setReviews(json.reviews || []);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load reviews');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = eventId || eventMeta?.id;
    if (!targetId) {
      toast.error('No event edition selected');
      return;
    }
    setSavingConfig(true);
    try {
      const res = await fetch(`/api/admin/events/${targetId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section: 'reviewConfig',
          data: config,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to save review settings');
        return;
      }
      toast.success('Review page settings saved');
      await loadData();
    } catch {
      toast.error('Network error saving settings');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleModerationPatch = async (
    review: AdminReviewItem,
    patch: { published?: boolean; featured?: boolean; displayFeedback?: string | null }
  ) => {
    try {
      const res = await fetch(`/api/admin/reviews/${review.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Update failed');
        return false;
      }
      setReviews((prev) => prev.map((r) => (r.id === review.id ? json.review : r)));
      toast.success('Review updated');
      return true;
    } catch {
      toast.error('Network error updating review');
      return false;
    }
  };

  const handleSaveDisplayFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReview) return;
    setSavingEdit(true);
    const ok = await handleModerationPatch(editingReview, {
      displayFeedback: editDisplayText.trim() ? editDisplayText.trim() : null,
    });
    setSavingEdit(false);
    if (ok) {
      setEditingReview(null);
      setEditDisplayText('');
    }
  };

  const handleDelete = async (review: AdminReviewItem) => {
    const confirmed = window.confirm(
      `Permanently delete review from ${review.participantName} (${review.participantEmail})?`
    );
    if (!confirmed) return;
    try {
      const res = await fetch(`/api/admin/reviews/${review.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Delete failed');
        return;
      }
      toast.success('Review deleted');
      await loadData();
    } catch {
      toast.error('Network error deleting review');
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualSaving(true);
    try {
      const res = await fetch('/api/admin/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: eventId || eventMeta?.id,
          ...manualForm,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to add manual review');
        return;
      }
      toast.success('Manual review added');
      setShowManualModal(false);
      setManualForm({
        participantName: '',
        participantEmail: '',
        teamId: '',
        teamName: '',
        college: '',
        track: '',
        overallRating: 5,
        organizationRating: 5,
        mentorshipRating: 5,
        venueRating: 5,
        highlights: '',
        improvements: '',
        feedback: '',
        allowPublic: true,
        published: true,
        featured: false,
      });
      await loadData();
    } catch {
      toast.error('Network error creating review');
    } finally {
      setManualSaving(false);
    }
  };

  const filteredReviews = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews.filter((r) => {
      if (filterMode === 'published' && !r.published) return false;
      if (filterMode === 'hidden' && r.published) return false;
      if (filterMode === 'featured' && !r.featured) return false;
      if (filterMode === 'manual' && r.source !== 'manual') return false;
      if (filterMode === 'no_consent' && r.allowPublic) return false;
      if (!q) return true;
      return (
        r.participantName.toLowerCase().includes(q) ||
        r.participantEmail.toLowerCase().includes(q) ||
        r.teamId.toLowerCase().includes(q) ||
        r.teamName.toLowerCase().includes(q) ||
        r.college.toLowerCase().includes(q) ||
        r.feedback.toLowerCase().includes(q)
      );
    });
  }, [reviews, search, filterMode]);

  const exportUrl = eventId
    ? `/api/admin/reviews/export?event=${encodeURIComponent(eventId)}`
    : '/api/admin/reviews/export';

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-neutral-400 font-mono text-sm">
        <RefreshCw className="w-5 h-5 animate-spin mr-2 text-primary" />
        Loading reviews console...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-mono tracking-tight text-white flex items-center gap-2.5">
            <MessageSquare className="w-6 h-6 text-primary" />
            <span>Post-Hackathon Reviews &amp; Feedback</span>
          </h1>
          <p className="text-xs text-neutral-400 font-mono mt-1">
            Control the public /review page, edit prompts, moderate consented reviews, and export CSV.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/review"
            target="_blank"
            className="px-3.5 py-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-mono inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open /review
          </Link>
          <a
            href={exportUrl}
            className="px-3.5 py-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-mono inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </a>
          <button
            type="button"
            onClick={() => setShowManualModal(true)}
            className="px-3.5 py-2 rounded-lg bg-primary text-black font-mono font-bold text-xs inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Manual Review
          </button>
        </div>
      </div>

      {/* Live Status + Participant Averages */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="rounded-xl border border-white/10 bg-[#12141C] p-4">
          <div className="text-[11px] font-mono text-neutral-400 uppercase">Portal Status</div>
          <div
            className={`mt-1 text-sm font-mono font-bold uppercase ${
              availability === 'open'
                ? 'text-emerald-400'
                : availability === 'waiting_for_end'
                ? 'text-amber-400'
                : 'text-rose-400'
            }`}
          >
            {availability === 'open'
              ? 'Open'
              : availability === 'waiting_for_end'
              ? 'Waiting for End'
              : 'Closed'}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#12141C] p-4">
          <div className="text-[11px] font-mono text-neutral-400 uppercase">Participant Reviews</div>
          <div className="mt-1 text-2xl font-mono font-bold text-white">{stats.participantCount}</div>
          <div className="text-[10px] font-mono text-neutral-500">manual excluded from avg</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#12141C] p-4">
          <div className="text-[11px] font-mono text-neutral-400 uppercase">Avg Overall</div>
          <div className="mt-1 text-2xl font-mono font-bold text-primary">
            {stats.participantCount > 0 ? stats.overall.toFixed(1) : 'N/A'}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#12141C] p-4">
          <div className="text-[11px] font-mono text-neutral-400 uppercase">Organization</div>
          <div className="mt-1 text-2xl font-mono font-bold text-white">
            {stats.participantCount > 0 ? stats.organization.toFixed(1) : 'N/A'}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#12141C] p-4">
          <div className="text-[11px] font-mono text-neutral-400 uppercase">Mentorship</div>
          <div className="mt-1 text-2xl font-mono font-bold text-white">
            {stats.participantCount > 0 ? stats.mentorship.toFixed(1) : 'N/A'}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#12141C] p-4">
          <div className="text-[11px] font-mono text-neutral-400 uppercase">Venue</div>
          <div className="mt-1 text-2xl font-mono font-bold text-white">
            {stats.participantCount > 0 ? stats.venue.toFixed(1) : 'N/A'}
          </div>
        </div>
      </div>

      {/* Review Page Settings & Editable Copy */}
      <form
        onSubmit={handleSaveConfig}
        className="rounded-2xl border border-white/10 bg-[#12141C] p-6 space-y-6"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 className="font-mono font-bold text-base text-white">
              Review Page Controls &amp; Copy
            </h2>
            <p className="text-xs font-mono text-neutral-400 mt-0.5">
              Turn /review on or off and customize the page heading and prompts.
            </p>
          </div>
          <button
            type="submit"
            disabled={savingConfig}
            className="px-4 py-2 rounded-lg bg-primary text-black font-mono font-bold text-xs inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {savingConfig ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save Controls
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 font-mono text-xs">
          {[
            {
              key: 'enabled' as const,
              title: 'Enable /review Page',
              desc: 'Master ON/OFF switch for the public review page',
            },
            {
              key: 'onlyAfterEnd' as const,
              title: 'Only Open After Hackathon Ends',
              desc: 'Wait until event timer reaches ended phase',
            },
            {
              key: 'allowSubmissions' as const,
              title: 'Accept New Submissions',
              desc: 'Allow registered participants to submit reviews',
            },
            {
              key: 'showPublicReviews' as const,
              title: 'Show Public Reviews Wall',
              desc: 'Display published consented reviews below the form',
            },
            {
              key: 'autoApprove' as const,
              title: 'Auto-Approve Consented Reviews',
              desc: 'Publish immediately if participant checked allowPublic',
            },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-start gap-3 p-3.5 rounded-xl border border-white/10 bg-black/30 cursor-pointer hover:border-white/20"
            >
              <input
                type="checkbox"
                checked={config[item.key]}
                onChange={(e) => setConfig({ ...config, [item.key]: e.target.checked })}
                className="mt-0.5 w-4 h-4 accent-[#EA580C]"
              />
              <div>
                <div className="font-bold text-white">{item.title}</div>
                <div className="text-[11px] text-neutral-400 mt-0.5">{item.desc}</div>
              </div>
            </label>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-mono text-xs">
          <div>
            <label className="block text-neutral-300 mb-1">Page Heading</label>
            <input
              type="text"
              required
              maxLength={140}
              value={config.heading}
              onChange={(e) => setConfig({ ...config, heading: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-neutral-300 mb-1">Thank-You Message</label>
            <input
              type="text"
              required
              maxLength={500}
              value={config.thankYouMessage}
              onChange={(e) => setConfig({ ...config, thankYouMessage: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white focus:outline-none focus:border-primary"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-neutral-300 mb-1">Page Subtitle / Intro</label>
            <textarea
              rows={2}
              required
              maxLength={500}
              value={config.subtitle}
              onChange={(e) => setConfig({ ...config, subtitle: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-neutral-300 mb-1">Highlights Prompt</label>
            <input
              type="text"
              required
              maxLength={200}
              value={config.highlightsPrompt}
              onChange={(e) => setConfig({ ...config, highlightsPrompt: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-neutral-300 mb-1">Improvements Prompt</label>
            <input
              type="text"
              required
              maxLength={200}
              value={config.improvementsPrompt}
              onChange={(e) => setConfig({ ...config, improvementsPrompt: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white focus:outline-none focus:border-primary"
            />
          </div>
        </div>
      </form>

      {/* Moderation List */}
      <div className="rounded-2xl border border-white/10 bg-[#12141C] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-mono font-bold text-base text-white">
            Submitted Reviews ({filteredReviews.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, team, college..."
                className="pl-8 pr-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-xs font-mono text-white placeholder:text-neutral-500 focus:outline-none focus:border-primary"
              />
            </div>
            <div className="w-44">
              <SelectDropdown
                value={filterMode}
                onChange={setFilterMode}
                options={[
                  { value: 'all', label: 'All Reviews' },
                  { value: 'published', label: 'Published' },
                  { value: 'hidden', label: 'Hidden' },
                  { value: 'featured', label: 'Featured' },
                  { value: 'manual', label: 'Manual Only' },
                  { value: 'no_consent', label: 'Private (No Consent)' },
                ]}
              />
            </div>
          </div>
        </div>

        {filteredReviews.length === 0 ? (
          <div className="py-12 text-center font-mono text-xs text-neutral-400">
            No reviews match your current filter.
          </div>
        ) : (
          <div className="space-y-4">
            {filteredReviews.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-white/10 bg-black/30 p-5 space-y-3"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-sm text-white">
                        {r.participantName}
                      </span>
                      <span className="font-mono text-xs text-neutral-400">
                        ({r.participantEmail})
                      </span>
                      {r.source === 'manual' && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          Manual
                        </span>
                      )}
                      {!r.allowPublic && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-rose-500/15 text-rose-300 border border-rose-500/30">
                          Private (No Public Consent)
                        </span>
                      )}
                      {r.published && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          Published
                        </span>
                      )}
                      {r.featured && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-primary/15 text-primary border border-primary/40">
                          Featured
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[11px] text-neutral-400">
                      {[r.teamId, r.teamName, r.college, r.track].filter(Boolean).join(' | ')}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 pt-1 font-mono text-xs text-neutral-300">
                      <span className="inline-flex items-center gap-1 text-primary font-bold">
                        <Star className="w-3.5 h-3.5 fill-primary text-primary" />
                        Overall: {r.overallRating}/5
                      </span>
                      <span>Org: {r.organizationRating}/5</span>
                      <span>Mentors: {r.mentorshipRating}/5</span>
                      <span>Venue: {r.venueRating}/5</span>
                    </div>
                  </div>

                  {/* Moderation Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={!r.allowPublic && !r.published}
                      title={
                        !r.allowPublic
                          ? 'Participant did not consent to public display'
                          : r.published
                          ? 'Hide from public wall'
                          : 'Publish to public wall'
                      }
                      onClick={() => handleModerationPatch(r, { published: !r.published })}
                      className="px-2.5 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed text-xs font-mono inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {r.published ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {r.published ? 'Hide' : 'Publish'}
                    </button>

                    <button
                      type="button"
                      disabled={!r.allowPublic}
                      onClick={() => handleModerationPatch(r, { featured: !r.featured })}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono inline-flex items-center gap-1.5 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer ${
                        r.featured
                          ? 'border-primary/50 bg-primary/15 text-primary'
                          : 'border-white/15 bg-white/5 hover:bg-white/10 text-neutral-200'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {r.featured ? 'Unfeature' : 'Feature'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingReview(r);
                        setEditDisplayText(r.displayFeedback ?? r.feedback);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-mono inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit Display Copy
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(r)}
                      className="px-2.5 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-mono inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>

                {/* Original Feedback + Optional Edited Display Copy */}
                <div className="space-y-2 text-xs font-mono">
                  <div className="p-3 rounded-lg bg-black/40 border border-white/5 text-neutral-200 whitespace-pre-line">
                    <span className="text-[10px] uppercase text-neutral-500 block mb-1">
                      Original Participant Feedback (Immutable)
                    </span>
                    {r.feedback}
                  </div>
                  {r.displayFeedback && (
                    <div className="p-3 rounded-lg bg-primary/5 border border-primary/30 text-neutral-100 whitespace-pre-line">
                      <span className="text-[10px] uppercase text-primary block mb-1">
                        Public Display Override (Shown as &quot;Edited by organisers&quot;)
                      </span>
                      {r.displayFeedback}
                    </div>
                  )}
                  {(r.highlights || r.improvements) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] text-neutral-300">
                      {r.highlights && (
                        <div className="p-2.5 rounded-lg bg-black/30 border border-white/5">
                          <span className="text-emerald-400 uppercase font-bold">Highlights: </span>
                          {r.highlights}
                        </div>
                      )}
                      {r.improvements && (
                        <div className="p-2.5 rounded-lg bg-black/30 border border-white/5">
                          <span className="text-amber-300 uppercase font-bold">Improvements: </span>
                          {r.improvements}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit displayFeedback Modal */}
      {editingReview && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveDisplayFeedback}
            className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#12141C] p-6 space-y-4 font-mono text-xs"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-sm font-bold text-white">
                Edit Public Display Copy ({editingReview.participantName})
              </h3>
              <button
                type="button"
                onClick={() => setEditingReview(null)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-neutral-400 leading-relaxed">
              Participant ratings and original feedback are preserved verbatim and cannot be altered. Use this field only to fix typos or redact personal details; the public card will display an &quot;Edited by organisers&quot; badge. Clear the box to revert to the original text.
            </p>
            <div className="p-3 rounded-lg bg-black/40 border border-white/10 text-neutral-300">
              <div className="text-[10px] uppercase text-neutral-500 mb-1">Original</div>
              {editingReview.feedback}
            </div>
            <div>
              <label className="block text-neutral-300 mb-1">Public Display Text</label>
              <textarea
                rows={4}
                maxLength={2000}
                value={editDisplayText}
                onChange={(e) => setEditDisplayText(e.target.value)}
                className="w-full p-3 rounded-lg bg-black/50 border border-white/15 text-white focus:outline-none focus:border-primary"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingReview(null)}
                className="px-4 py-2 rounded-lg border border-white/15 text-neutral-300 hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 rounded-lg bg-primary text-black font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {savingEdit ? 'Saving...' : 'Save Display Copy'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Manual Review Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateManual}
            className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#12141C] p-6 space-y-4 font-mono text-xs my-8"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-sm font-bold text-white">Add Manual Organiser-Entered Review</h3>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-neutral-400">
              Manual reviews are labelled publicly as &quot;Organiser-entered review&quot; and excluded from participant rating averages.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-neutral-300 mb-1">Participant Name *</label>
                <input
                  type="text"
                  required
                  value={manualForm.participantName}
                  onChange={(e) => setManualForm({ ...manualForm, participantName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="block text-neutral-300 mb-1">Email (unique per event) *</label>
                <input
                  type="email"
                  required
                  value={manualForm.participantEmail}
                  onChange={(e) => setManualForm({ ...manualForm, participantEmail: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="block text-neutral-300 mb-1">Team Name</label>
                <input
                  type="text"
                  value={manualForm.teamName}
                  onChange={(e) => setManualForm({ ...manualForm, teamName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="block text-neutral-300 mb-1">College</label>
                <input
                  type="text"
                  value={manualForm.college}
                  onChange={(e) => setManualForm({ ...manualForm, college: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="block text-neutral-300 mb-1">Overall Rating (1-5)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={manualForm.overallRating}
                  onChange={(e) =>
                    setManualForm({ ...manualForm, overallRating: Number(e.target.value) || 5 })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="block text-neutral-300 mb-1">Track</label>
                <input
                  type="text"
                  value={manualForm.track}
                  onChange={(e) => setManualForm({ ...manualForm, track: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-neutral-300 mb-1">Review Text *</label>
              <textarea
                rows={3}
                required
                minLength={10}
                maxLength={2000}
                value={manualForm.feedback}
                onChange={(e) => setManualForm({ ...manualForm, feedback: e.target.value })}
                className="w-full p-3 rounded-lg bg-black/40 border border-white/15 text-white"
              />
            </div>
            <div className="flex flex-wrap gap-4">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={manualForm.allowPublic}
                  onChange={(e) => setManualForm({ ...manualForm, allowPublic: e.target.checked })}
                  className="accent-[#EA580C]"
                />
                <span>Has public consent</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={manualForm.published}
                  onChange={(e) => setManualForm({ ...manualForm, published: e.target.checked })}
                  className="accent-[#EA580C]"
                />
                <span>Publish immediately</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={manualForm.featured}
                  onChange={(e) => setManualForm({ ...manualForm, featured: e.target.checked })}
                  className="accent-[#EA580C]"
                />
                <span>Featured</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="px-4 py-2 rounded-lg border border-white/15 text-neutral-300 hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={manualSaving}
                className="px-4 py-2 rounded-lg bg-primary text-black font-bold disabled:opacity-50 cursor-pointer"
              >
                {manualSaving ? 'Adding...' : 'Add Manual Review'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
