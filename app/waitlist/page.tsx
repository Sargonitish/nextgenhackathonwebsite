'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Clock, Home, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import GoogleSignInButton, {
  type GoogleVerifiedUser,
} from '@/components/public/GoogleSignInButton';
import { useStudentAuth } from '@/context/StudentAuthContext';

export default function PriorityWaitlistPage() {
  const { user, loading: authLoading, login } = useStudentAuth();
  const [eventName, setEventName] = useState('HackX 2026');
  const [tracks, setTracks] = useState<string[]>([]);
  const [teamName, setTeamName] = useState('');
  const [track, setTrack] = useState('');
  const [leaderName, setLeaderName] = useState('');
  const [leaderPhone, setLeaderPhone] = useState('');
  const [college, setCollege] = useState('');
  const [memberCount, setMemberCount] = useState(2);
  const [submitting, setSubmitting] = useState(false);
  const [joined, setJoined] = useState(false);
  const prefilledLeaderNameRef = useRef(false);

  useEffect(() => {
    fetch('/api/public/site', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (data?.event?.name) setEventName(data.event.name);
        const list = (data?.event?.tracks || []).map((t: any) => t.title).filter(Boolean);
        setTracks(list);
        if (list[0]) setTrack((prev) => prev || list[0]);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user?.name && !prefilledLeaderNameRef.current) {
      prefilledLeaderNameRef.current = true;
      setLeaderName((prev) => prev || user.name);
    }
  }, [user?.name]);

  const handleGoogleSuccess = async (gUser: GoogleVerifiedUser) => {
    await login(gUser);
    if (gUser.name && !prefilledLeaderNameRef.current) {
      prefilledLeaderNameRef.current = true;
      setLeaderName((prev) => prev || gUser.name);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user?.token) headers.Authorization = `Bearer ${user.token}`;
      const res = await fetch('/api/public/waitlist', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          teamName: teamName.trim(),
          track: track.trim() || 'Open Innovation',
          leaderName: leaderName.trim(),
          leaderPhone: leaderPhone.trim(),
          college: college.trim(),
          memberCount,
          ...(user?.token ? { googleToken: user.token } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Could not join waitlist');
        return;
      }
      setJoined(true);
      toast.success(json.message || 'Added to Priority Waitlist!');
    } catch {
      toast.error('Network error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#0A0B0F] text-offwhite px-4 py-12 sm:py-16">
      <div className="max-w-xl mx-auto space-y-6">
        <header className="flex items-end justify-between gap-4 border-b border-rule pb-5">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-signal">
              {eventName} {'//'} Priority Waitlist
            </p>
            <h1 className="font-display text-3xl font-bold mt-1">Join the Waitlist</h1>
          </div>
          <Link
            href="/"
            className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/85 font-mono text-xs uppercase inline-flex items-center gap-1.5"
          >
            <Home className="w-3.5 h-3.5" />
            Home
          </Link>
        </header>

        {authLoading ? (
          <div className="border border-rule bg-[#12141C] p-10 flex items-center justify-center gap-2 font-mono text-xs text-offwhite/70">
            <Loader2 className="w-4 h-4 animate-spin text-signal" />
            <span>Loading...</span>
          </div>
        ) : joined ? (
          <div className="border border-emerald-500/40 bg-emerald-500/10 p-6 space-y-3 font-mono text-xs text-emerald-200">
            <div className="flex items-center gap-2 font-display text-lg font-bold text-emerald-300">
              <CheckCircle2 className="w-5 h-5" />
              <span>You Are on the Priority Waitlist</span>
            </div>
            <p>
              If a team slot opens up, the organizers will send a 24-hour private registration link directly to your Google email.
            </p>
            <Link
              href="/find-team"
              className="inline-flex px-4 py-2 bg-signal text-[#0A0B0F] font-bold uppercase"
            >
              Browse Teammate Finder
            </Link>
          </div>
        ) : !user ? (
          <div className="border border-rule bg-[#12141C] p-6 space-y-4">
            <div className="flex items-center gap-2 font-display text-lg font-bold">
              <Clock className="w-5 h-5 text-signal" />
              <span>Sign in with Google</span>
            </div>
            <p className="font-mono text-xs text-offwhite/70">
              Verify your Google account to reserve a place in the priority waitlist queue (no payment required until promoted).
            </p>
            <GoogleSignInButton onSuccess={handleGoogleSuccess} label="Continue with Google" />
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="border border-rule bg-[#12141C] p-6 space-y-4 font-mono text-xs"
          >
            <p className="text-offwhite/70">
              Signed in as <strong className="text-offwhite">{user.email}</strong>. No fee is charged to join the waitlist.
            </p>

            <div>
              <label className="block text-offwhite/80 mb-1">Team Name *</label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={50}
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="Team Horizon"
                className="w-full px-3 py-2.5 bg-[#0A0B0F] border border-rule text-offwhite"
              />
            </div>

            {tracks.length > 0 && (
              <div className="space-y-1.5">
                <label className="block text-offwhite/80">Preferred Track *</label>
                <div className="flex flex-wrap gap-1.5">
                  {tracks.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTrack(t)}
                      className={`px-3 py-1.5 border cursor-pointer ${
                        track === t
                          ? 'border-signal bg-signal text-[#0A0B0F] font-bold'
                          : 'border-rule bg-[#0A0B0F] text-offwhite/75'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-offwhite/80 mb-1">Leader Full Name *</label>
                <input
                  type="text"
                  required
                  value={leaderName}
                  onChange={(e) => setLeaderName(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#0A0B0F] border border-rule text-offwhite"
                />
              </div>
              <div>
                <label className="block text-offwhite/80 mb-1">10-Digit Mobile *</label>
                <input
                  type="tel"
                  required
                  pattern="[6-9][0-9]{9}"
                  value={leaderPhone}
                  onChange={(e) => setLeaderPhone(e.target.value)}
                  placeholder="9876543210"
                  className="w-full px-3 py-2.5 bg-[#0A0B0F] border border-rule text-offwhite"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-offwhite/80 mb-1">College *</label>
                <input
                  type="text"
                  required
                  value={college}
                  onChange={(e) => setCollege(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#0A0B0F] border border-rule text-offwhite"
                />
              </div>
              <div>
                <label className="block text-offwhite/80 mb-1">Team Size</label>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={memberCount}
                  onChange={(e) => setMemberCount(Number(e.target.value) || 2)}
                  className="w-full px-3 py-2.5 bg-[#0A0B0F] border border-rule text-offwhite"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] bg-signal text-[#0A0B0F] font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Joining...' : 'Join Priority Waitlist'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
