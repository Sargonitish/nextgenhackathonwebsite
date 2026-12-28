'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Home, Loader2, Plus, Trash2, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import GoogleSignInButton, {
  type GoogleVerifiedUser,
} from '@/components/public/GoogleSignInButton';
import { useStudentAuth } from '@/context/StudentAuthContext';
import { TEAMMATE_SKILL_OPTIONS } from '@/lib/tier3';

interface TeammatePostItem {
  id: string;
  authorName: string;
  college: string;
  roleType: 'looking_for_team' | 'looking_for_member';
  teamName: string;
  preferredTrack: string;
  skills: string[];
  bio: string;
  contactInfo: string;
  createdAt: string;
  isMine: boolean;
}

export default function TeammateFinderPage() {
  const { user, loading: authLoading, login } = useStudentAuth();
  const [loading, setLoading] = useState(true);
  const [eventName, setEventName] = useState('HackX 2026');
  const [open, setOpen] = useState(true);
  const [tracks, setTracks] = useState<string[]>([]);
  const [posts, setPosts] = useState<TeammatePostItem[]>([]);
  const [hasMyPost, setHasMyPost] = useState(false);

  const [roleFilter, setRoleFilter] = useState<'all' | 'looking_for_team' | 'looking_for_member'>(
    'all'
  );
  const [skillFilter, setSkillFilter] = useState<string>('all');
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const [authorName, setAuthorName] = useState('');
  const [college, setCollege] = useState('');
  const [roleType, setRoleType] = useState<'looking_for_team' | 'looking_for_member'>(
    'looking_for_team'
  );
  const [teamName, setTeamName] = useState('');
  const [preferredTrack, setPreferredTrack] = useState('');
  const [skills, setSkills] = useState<string[]>(['Frontend']);
  const [bio, setBio] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const prefilledAuthorRef = useRef(false);

  const loadBoard = useCallback(async (token?: string) => {
    setLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/public/teammates', {
        headers,
        credentials: 'include',
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      setEventName(data.eventName || 'HackX 2026');
      setOpen(Boolean(data.open));
      setTracks(data.tracks || []);
      setPosts(data.posts || []);
      if (data.myPost) {
        setHasMyPost(true);
        prefilledAuthorRef.current = true;
        setAuthorName(data.myPost.authorName || '');
        setCollege(data.myPost.college || '');
        setRoleType(data.myPost.roleType || 'looking_for_team');
        setTeamName(data.myPost.teamName || '');
        setPreferredTrack(data.myPost.preferredTrack || '');
        setSkills(Array.isArray(data.myPost.skills) ? data.myPost.skills : []);
        setBio(data.myPost.bio || '');
        setContactInfo(data.myPost.contactInfo || '');
      } else {
        setHasMyPost(false);
      }
    } catch {
      toast.error('Failed to load teammate board');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading) {
      loadBoard(user?.token);
    }
  }, [authLoading, user?.token, loadBoard]);

  useEffect(() => {
    if (!authLoading && !loading && user?.name && !hasMyPost && !prefilledAuthorRef.current) {
      prefilledAuthorRef.current = true;
      setAuthorName((prev) => prev || user.name);
    }
  }, [authLoading, loading, user?.name, hasMyPost]);

  const handleGoogleSuccess = async (gUser: GoogleVerifiedUser) => {
    await login(gUser);
    if (!prefilledAuthorRef.current && gUser.name) {
      prefilledAuthorRef.current = true;
      setAuthorName((prev) => prev || gUser.name);
    }
    await loadBoard(gUser.token);
  };

  const toggleSkill = (s: string) => {
    setSkills((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : prev.length < 8 ? [...prev, s] : prev
    );
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (skills.length === 0) {
      toast.error('Select at least 1 skill');
      return;
    }
    setSaving(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user?.token) headers.Authorization = `Bearer ${user.token}`;
      const res = await fetch('/api/public/teammates', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          authorName,
          college,
          roleType,
          teamName,
          preferredTrack,
          skills,
          bio,
          contactInfo,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Could not publish card');
        return;
      }
      toast.success(json.message || 'Card published!');
      setShowForm(false);
      await loadBoard(user?.token);
    } catch {
      toast.error('Network error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMine = async () => {
    try {
      const headers: Record<string, string> = {};
      if (user?.token) headers.Authorization = `Bearer ${user.token}`;
      const res = await fetch('/api/public/teammates', {
        method: 'DELETE',
        headers,
        credentials: 'include',
      });
      if (!res.ok) {
        toast.error('Failed to remove card');
        return;
      }
      toast.success('Your teammate card was removed');
      setShowForm(false);
      await loadBoard(user?.token);
    } catch {
      toast.error('Network error');
    }
  };

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      if (roleFilter !== 'all' && p.roleType !== roleFilter) return false;
      if (skillFilter !== 'all' && !p.skills.includes(skillFilter)) return false;
      return true;
    });
  }, [posts, roleFilter, skillFilter]);

  return (
    <main className="min-h-screen bg-[#0A0B0F] text-offwhite px-4 py-12 sm:py-16">
      <div className="max-w-5xl mx-auto space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-rule pb-6">
          <div className="space-y-1.5">
            <p className="font-mono text-[11px] uppercase tracking-widest text-signal">
              {eventName} {'//'} Teammate Finder
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
              Find Your Hackathon Squad
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {open && (
              <button
                type="button"
                onClick={() => setShowForm((v) => !v)}
                className="min-h-[40px] px-4 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                {hasMyPost ? 'Edit My Card' : 'Post Your Card'}
              </button>
            )}
            <Link
              href="/register"
              className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/85 hover:border-signal font-mono text-xs uppercase tracking-wider inline-flex items-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Register Team
            </Link>
            <Link
              href="/"
              className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/85 hover:border-signal font-mono text-xs uppercase tracking-wider inline-flex items-center gap-1.5"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              Home
            </Link>
          </div>
        </header>

        {showForm && open && (
          <section className="border border-signal/40 bg-[#12141C] p-6 space-y-4 font-mono text-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">
                {hasMyPost ? 'Update Your Teammate Card' : 'Post on Teammate Finder'}
              </h2>
              {hasMyPost && (
                <button
                  type="button"
                  onClick={handleDeleteMine}
                  className="px-3 py-1.5 border border-red-500/40 bg-red-500/10 text-red-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove Card
                </button>
              )}
            </div>

            {!user ? (
              <div className="space-y-3">
                <p className="text-offwhite/75">
                  Sign in with Google to publish or manage your Teammate Finder card.
                </p>
                <GoogleSignInButton onSuccess={handleGoogleSuccess} label="Continue with Google" />
              </div>
            ) : (
              <form onSubmit={handleSavePost} className="space-y-4">
                <div className="flex gap-2">
                  {(
                    [
                      { key: 'looking_for_team', label: 'I am Looking for a Team' },
                      { key: 'looking_for_member', label: 'My Team Needs a Member' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setRoleType(item.key)}
                      className={`flex-1 py-2.5 border font-bold uppercase cursor-pointer ${
                        roleType === item.key
                          ? 'border-signal bg-signal text-[#0A0B0F]'
                          : 'border-rule bg-[#0A0B0F] text-offwhite/75'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="Your Name *"
                    className="px-3 py-2 bg-[#0A0B0F] border border-rule text-offwhite"
                  />
                  <input
                    type="text"
                    required
                    value={college}
                    onChange={(e) => setCollege(e.target.value)}
                    placeholder="College / Department *"
                    className="px-3 py-2 bg-[#0A0B0F] border border-rule text-offwhite"
                  />
                  {roleType === 'looking_for_member' && (
                    <input
                      type="text"
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      placeholder="Team Name (optional)"
                      className="px-3 py-2 bg-[#0A0B0F] border border-rule text-offwhite"
                    />
                  )}
                  <input
                    type="text"
                    required
                    value={contactInfo}
                    onChange={(e) => setContactInfo(e.target.value)}
                    placeholder="Public Contact (Discord / LinkedIn / Email / Phone) *"
                    className="px-3 py-2 bg-[#0A0B0F] border border-rule text-offwhite"
                  />
                </div>

                {tracks.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {tracks.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setPreferredTrack((prev) => (prev === t ? '' : t))}
                        className={`px-2.5 py-1 border text-[11px] cursor-pointer ${
                          preferredTrack === t
                            ? 'border-signal bg-signal/15 text-signal font-bold'
                            : 'border-rule bg-[#0A0B0F] text-offwhite/70'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5">
                  <p className="text-offwhite/70">Select Skills (1 to 8):</p>
                  <div className="flex flex-wrap gap-1.5">
                    {TEAMMATE_SKILL_OPTIONS.map((skill) => (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => toggleSkill(skill)}
                        className={`px-2.5 py-1 border text-[11px] cursor-pointer ${
                          skills.includes(skill)
                            ? 'border-signal bg-signal text-[#0A0B0F] font-bold'
                            : 'border-rule bg-[#0A0B0F] text-offwhite/75'
                        }`}
                      >
                        {skill}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  rows={3}
                  required
                  minLength={10}
                  maxLength={400}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Share what you build, your experience, or what role your team needs..."
                  className="w-full px-3 py-2 bg-[#0A0B0F] border border-rule text-offwhite"
                />

                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 bg-signal text-[#0A0B0F] font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Publishing...' : hasMyPost ? 'Update Card' : 'Publish Card'}
                </button>
              </form>
            )}
          </section>
        )}

        {loading ? (
          <div className="border border-rule bg-[#12141C] p-12 flex items-center justify-center gap-2 font-mono text-xs text-offwhite/70">
            <Loader2 className="w-4 h-4 animate-spin text-signal" />
            <span>Loading teammate board...</span>
          </div>
        ) : !open ? (
          <div className="border border-rule bg-[#12141C] p-10 text-center font-mono text-xs text-offwhite/70">
            Teammate Finder is closed because registration is currently closed for {eventName}.
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: 'all', label: `All (${posts.length})` },
                    { key: 'looking_for_team', label: 'Looking for Team' },
                    { key: 'looking_for_member', label: 'Teams Recruiting' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setRoleFilter(item.key)}
                    className={`px-3 py-1.5 border cursor-pointer ${
                      roleFilter === item.key
                        ? 'border-signal bg-signal text-[#0A0B0F] font-bold'
                        : 'border-rule bg-[#12141C] text-offwhite/75'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSkillFilter('all')}
                  className={`px-2.5 py-1 border text-[11px] cursor-pointer ${
                    skillFilter === 'all'
                      ? 'border-signal text-signal font-bold'
                      : 'border-rule text-offwhite/65'
                  }`}
                >
                  Any Skill
                </button>
                {TEAMMATE_SKILL_OPTIONS.map((skill) => (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => setSkillFilter(skill)}
                    className={`px-2.5 py-1 border text-[11px] cursor-pointer ${
                      skillFilter === skill
                        ? 'border-signal text-signal font-bold'
                        : 'border-rule text-offwhite/65'
                    }`}
                  >
                    {skill}
                  </button>
                ))}
              </div>
            </div>

            {filteredPosts.length === 0 ? (
              <div className="border border-rule bg-[#12141C] p-10 text-center font-mono text-xs text-offwhite/65 space-y-2">
                <Users className="w-7 h-7 mx-auto text-offwhite/40" />
                <p>No teammate cards match your filter yet. Be the first to post!</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredPosts.map((p) => (
                  <article
                    key={p.id}
                    className="border border-rule bg-[#12141C] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase">
                        <span
                          className={`px-2 py-0.5 border font-bold ${
                            p.roleType === 'looking_for_member'
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                              : 'border-signal/40 bg-signal/10 text-signal'
                          }`}
                        >
                          {p.roleType === 'looking_for_member'
                            ? `Recruiting${p.teamName ? `: ${p.teamName}` : ''}`
                            : 'Looking for Team'}
                        </span>
                        {p.preferredTrack && (
                          <span className="text-offwhite/60 truncate">{p.preferredTrack}</span>
                        )}
                      </div>

                      <div>
                        <h2 className="font-display text-lg font-bold text-offwhite">
                          {p.authorName}
                        </h2>
                        <p className="font-mono text-[11px] text-offwhite/60">{p.college}</p>
                      </div>

                      <p className="text-xs text-offwhite/80 leading-relaxed">{p.bio}</p>

                      <div className="flex flex-wrap gap-1.5">
                        {p.skills.map((skill) => (
                          <span
                            key={skill}
                            className="px-2 py-0.5 border border-rule bg-[#0A0B0F] font-mono text-[10px] text-offwhite/80"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-rule font-mono text-xs flex items-center justify-between gap-2">
                      <span className="text-offwhite/55">Contact:</span>
                      <span className="text-signal font-bold truncate">{p.contactInfo}</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
