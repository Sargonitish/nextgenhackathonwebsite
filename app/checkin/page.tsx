'use client';

import { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';

const CheckinScanner = dynamic(() => import('@/components/shared/CheckinScanner'), {
  ssr: false,
  loading: () => (
    <div className="h-64 rounded-2xl border border-white/10 bg-[#12141C] flex items-center justify-center font-mono text-xs text-muted">
      Loading camera scanner...
    </div>
  ),
});
import {
  QrCode,
  Search,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Users,
  Camera,
  ArrowLeft,
  Check,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { toast } from 'sonner';
import { playScanFeedback } from '@/lib/scanFeedback';
import { fetchWithTimeout } from '@/lib/fetchSafe';

function CheckinDeskContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const teamParam = searchParams.get('team');
  const manualParam = searchParams.get('manual');
  const tokenParam = searchParams.get('token');
  const fromParam = searchParams.get('from');

  const [activeTab, setActiveTab] = useState<'camera' | 'manual'>('camera');
  const [manualQuery, setManualQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);

  // Staff Session & Dynamic Exit Destination
  const [staffInfo, setStaffInfo] = useState<{ role?: string; name?: string } | null>(null);
  const [exitHref, setExitHref] = useState<string>('/organizer');

  // Desk Stats Counter & Distribution Checkpoints
  const [deskStats, setDeskStats] = useState({ checkedIn: 0, total: 0 });
  const [checkpoints, setCheckpoints] = useState<
    Array<{
      key: string;
      label: string;
      mode: 'per_team' | 'per_member';
      redeemedTeams: number;
      redeemedServings: number;
    }>
  >([]);
  const [deskMode, setDeskMode] = useState<string>('checkin');

  // Lookup Result
  const [team, setTeam] = useState<any>(null);
  const [teamRedemptions, setTeamRedemptions] = useState<
    Record<string, { redeemedCount: number; redeemedByName: string; redeemedAt: string }>
  >({});
  const [tableNumber, setTableNumber] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isAlreadyCheckedIn, setIsAlreadyCheckedIn] = useState(false);
  const [checkedInAt, setCheckedInAt] = useState<string | null>(null);
  const [checkedInBy, setCheckedInBy] = useState<any>(null);
  const [presentMemberIds, setPresentMemberIds] = useState<string[]>([]);
  const [scannedToken, setScannedToken] = useState<string | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [adminOverride, setAdminOverride] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearResetTimer = useCallback(() => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearResetTimer();
    };
  }, [clearResetTimer]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('hackx_checkin_sound');
      if (saved === '0') setSoundEnabled(false);
    } catch {}
  }, []);

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('hackx_checkin_sound', next ? '1' : '0');
      } catch {}
      if (next) playScanFeedback('success', true);
      return next;
    });
  };

  const fetchDeskContext = useCallback(async () => {
    const safeFrom =
      fromParam && fromParam.startsWith('/') && !fromParam.startsWith('//')
        ? fromParam
        : null;

    try {
      // 1. Fetch Staff session context & accurate stats
      const staffRes = await fetch('/api/staff/checkin');
      if (staffRes.ok) {
        const staffData = await staffRes.json();
        if (staffData.stats) {
          setDeskStats({
            checkedIn: staffData.stats.checkedIn || 0,
            total: staffData.stats.total || 0,
          });
        }
        if (Array.isArray(staffData.checkpoints)) {
          setCheckpoints(staffData.checkpoints);
        }
        if (staffData.user) {
          setStaffInfo(staffData.user);
        }

        // Determine Exit Desk destination:
        // Priority 1: Valid relative 'from' parameter
        // Priority 2: Dashboard URL from API (/organizer or /admin)
        if (safeFrom) {
          setExitHref(safeFrom);
        } else if (staffData.dashboardUrl) {
          setExitHref(staffData.dashboardUrl);
        } else {
          setExitHref(staffData.user?.role === 'admin' ? '/admin' : '/organizer');
        }
        return;
      }
    } catch (err) {
      console.error('Failed to load staff context:', err);
    }

    // Fallback if staff endpoint didn't respond
    if (safeFrom) {
      setExitHref(safeFrom);
    } else {
      setExitHref('/organizer');
    }

    // Public stats fallback
    try {
      const pubRes = await fetch('/api/public/stats');
      if (pubRes.ok) {
        const pData = await pubRes.json();
        setDeskStats((prev) => ({ ...prev, total: pData.registeredTeamsCount || 0 }));
      }
    } catch {}
  }, [fromParam]);

  useEffect(() => {
    fetchDeskContext();
  }, [fetchDeskContext]);

  // Handle URL query parameters (auto-lookup from camera QR scan or ?manual= link)
  useEffect(() => {
    if (teamParam) {
      handleLookup(teamParam, tokenParam || undefined);
    } else if (manualParam) {
      setActiveTab('manual');
      setManualQuery(manualParam);
      handleLookup(manualParam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teamParam, manualParam, tokenParam]);

  const applySelectedTeam = (
    selected: any,
    tokenUsed?: string | null,
    redemptions?: Record<string, { redeemedCount: number; redeemedByName: string; redeemedAt: string }>
  ) => {
    setTeam(selected);
    setTeamRedemptions(redemptions || {});
    setTableNumber(selected.tableNumber || '');
    setSearchResults([]);
    setScannedToken(tokenUsed ? tokenUsed : null);
    setAdminOverride(false);
    setIsAlreadyCheckedIn(Boolean(selected.checkedIn));
    setCheckedInAt(selected.checkedInAt || null);
    setCheckedInBy(selected.checkedInBy || null);
    const membersList = selected.members || [];
    const initialPresentIds = selected.checkedIn
      ? membersList.filter((m: any) => Boolean(m.present)).map((m: any) => m._id)
      : membersList.map((m: any) => m._id);
    setPresentMemberIds(initialPresentIds);
  };

  const handleLookup = async (teamId: string, token?: string) => {
    if (!teamId.trim()) return;
    clearResetTimer();

    setLoading(true);
    setLookupError(null);
    setTeam(null);
    setSearchResults([]);
    setScannedToken(null);
    setAdminOverride(false);

    try {
      const res = await fetch('/api/staff/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'lookup',
          teamId: teamId.trim(),
          token,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        playScanFeedback('error', soundEnabled);
        setLookupError(data.error || 'Team not found or invalid token');
        setLoading(false);
        return;
      }

      if (data.team?.paymentStatus === 'pending' || data.team?.paymentStatus === 'rejected') {
        playScanFeedback('error', soundEnabled);
      } else if (
        (deskMode === 'checkin' && data.isAlreadyCheckedIn) ||
        (deskMode !== 'checkin' && data.redemptions?.[deskMode])
      ) {
        playScanFeedback('warning', soundEnabled);
      } else {
        playScanFeedback('success', soundEnabled);
      }

      applySelectedTeam(
        {
          ...data.team,
          checkedIn: data.isAlreadyCheckedIn,
          checkedInAt: data.checkedInAt,
          checkedInBy: data.checkedInBy,
        },
        token || null,
        data.redemptions || {}
      );
    } catch (err) {
      setLookupError('Network error during team lookup');
    } finally {
      setLoading(false);
    }
  };

  const handleManualSearch = async (query: string) => {
    const clean = query.trim();
    if (!clean) return;
    clearResetTimer();

    setLoading(true);
    setLookupError(null);
    setTeam(null);
    setSearchResults([]);
    setScannedToken(null);
    setAdminOverride(false);

    try {
      const res = await fetch('/api/staff/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'search',
          query: clean,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setLookupError(data.error || 'Search failed');
        return;
      }

      const list = data.teams || [];
      if (list.length === 0) {
        setLookupError(`No matching team or participant found for "${clean}".`);
      } else if (list.length === 1) {
        await handleLookup(list[0].teamId);
        return;
      } else {
        setSearchResults(list);
      }
    } catch {
      setLookupError('Network error during search');
    } finally {
      setLoading(false);
    }
  };

  // Callback from html5-qrcode camera
  const handleCameraScan = (decodedText: string) => {
    try {
      // Check if scanned text is a full URL with ?team= &token=
      if (decodedText.includes('team=')) {
        const url = new URL(decodedText);
        const teamId = url.searchParams.get('team');
        const token = url.searchParams.get('token');
        if (teamId) {
          handleLookup(teamId, token || undefined);
          return;
        }
      }
      // Scanned raw Team ID directly
      handleLookup(decodedText.trim());
    } catch {
      handleLookup(decodedText.trim());
    }
  };

  const toggleMemberPresent = (memberId: string) => {
    setPresentMemberIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  const handleConfirmCheckin = async () => {
    if (!team) return;

    if (presentMemberIds.length === 0) {
      toast.error('Select at least one team member to check in.');
      return;
    }

    setConfirming(true);
    try {
      const res = await fetchWithTimeout('/api/staff/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'confirm',
          teamId: team.teamId,
          presentMemberIds,
          adminOverride,
          tableNumber: tableNumber.trim(),
          ...(scannedToken ? { token: scannedToken } : {}),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        playScanFeedback('error', soundEnabled);
        toast.error(data.error || 'Failed to confirm check-in');
        setConfirming(false);
        return;
      }

      playScanFeedback('success', soundEnabled);

      toast.success(`Team ${team.teamId} checked in successfully!`);
      fetchDeskContext();

      // Return to scanner automatically after 2 seconds
      clearResetTimer();
      resetTimerRef.current = setTimeout(() => {
        resetTimerRef.current = null;
        setTeam(null);
        setScannedToken(null);
        setLookupError(null);
        setManualQuery('');
        setAdminOverride(false);
        setConfirming(false);
      }, 2000);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Network error confirming check-in');
      setConfirming(false);
    }
  };

  const handleRedeemCheckpoint = async () => {
    if (!team || deskMode === 'checkin') return;
    setConfirming(true);
    try {
      const res = await fetchWithTimeout('/api/staff/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'redeem_checkpoint',
          teamId: team.teamId,
          checkpointKey: deskMode,
          ...(scannedToken ? { token: scannedToken } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        playScanFeedback('error', soundEnabled);
        toast.error(data.error || 'Failed to redeem checkpoint');
        setConfirming(false);
        return;
      }
      playScanFeedback('success', soundEnabled);
      toast.success(data.message || 'Pass redeemed!');
      fetchDeskContext();
      clearResetTimer();
      resetTimerRef.current = setTimeout(() => {
        resetTimerRef.current = null;
        setTeam(null);
        setScannedToken(null);
        setLookupError(null);
        setManualQuery('');
        setConfirming(false);
      }, 1500);
    } catch {
      toast.error('Network error redeeming pass');
      setConfirming(false);
    }
  };

  const activeCheckpoint = checkpoints.find((c) => c.key === deskMode) || null;

  return (
    <div className="min-h-screen bg-[#09090f] text-white p-4 sm:p-6 lg:p-8 font-mono text-xs">
      <div className="max-w-xl mx-auto space-y-6">
        {/* Top Header & Live Counter */}
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <Link
            href={exitHref}
            className="inline-flex items-center gap-1.5 text-neutral-400 hover:text-white transition-colors"
            title={staffInfo?.role === 'admin' ? 'Exit to Admin Console' : 'Exit to Organizer Dashboard'}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Exit Desk</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSound}
              className={`px-2.5 py-1.5 rounded-full border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                soundEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-white/15 bg-white/5 text-neutral-400'
              }`}
              title={soundEnabled ? 'Mute scan audio and haptics' : 'Enable scan audio and haptics'}
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{soundEnabled ? 'Sound On' : 'Muted'}</span>
            </button>
            <div className="px-3.5 py-1.5 rounded-full bg-primary/10 border border-primary/30 text-primary font-bold">
              {deskStats.checkedIn} / {deskStats.total} Teams Checked In
            </div>
          </div>
        </div>

        {/* Title */}
        <div className="text-center">
          <h1 className="text-xl sm:text-2xl font-black text-white flex items-center justify-center gap-2">
            <QrCode className="w-6 h-6 text-primary" />
            {activeCheckpoint ? activeCheckpoint.label : 'Registration Desk Scanner'}
          </h1>
          <p className="text-neutral-400 text-[11px] mt-1">
            {activeCheckpoint
              ? `Scan team QR pass to issue ${activeCheckpoint.label} (${activeCheckpoint.redeemedServings} issued so far).`
              : 'Scan participant QR pass or search team ID to verify attendance.'}
          </p>
        </div>

        {/* Desk Mode Switcher: Gate Check-In vs Meal/Kit Checkpoints */}
        {checkpoints.length > 0 && (
          <div className="flex flex-wrap gap-1.5 justify-center">
            <button
              type="button"
              onClick={() => setDeskMode('checkin')}
              className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                deskMode === 'checkin'
                  ? 'border-primary bg-primary text-black'
                  : 'border-white/10 bg-[#12121c] text-neutral-300 hover:border-white/30'
              }`}
            >
              Gate Check-In
            </button>
            {checkpoints.map((cp) => (
              <button
                key={cp.key}
                type="button"
                onClick={() => setDeskMode(cp.key)}
                className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                  deskMode === cp.key
                    ? 'border-primary bg-primary text-black'
                    : 'border-white/10 bg-[#12121c] text-neutral-300 hover:border-white/30'
                }`}
              >
                {cp.label} ({cp.redeemedServings})
              </button>
            ))}
          </div>
        )}

        {/* Mode Selector (Camera vs Manual) */}
        {!team && !lookupError && (
          <div className="flex rounded-xl bg-[#12121c] p-1 border border-white/10">
            <button
              onClick={() => setActiveTab('camera')}
              className={`flex-1 py-2 rounded-lg font-bold flex items-center justify-center gap-2 transition-all ${
                activeTab === 'camera'
                  ? 'bg-primary text-black shadow-md'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Camera className="w-4 h-4" />
              Camera Scanner
            </button>
            <button
              onClick={() => setActiveTab('manual')}
              className={`flex-1 py-2 rounded-lg font-bold flex items-center justify-center gap-2 transition-all ${
                activeTab === 'manual'
                  ? 'bg-primary text-black shadow-md'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Search className="w-4 h-4" />
              Manual Search
            </button>
          </div>
        )}

        {/* Camera Scanner View */}
        {!team && !lookupError && activeTab === 'camera' && (
          <div className="p-6 rounded-3xl border border-white/10 bg-[#12121c] flex flex-col items-center">
            <CheckinScanner
              onScan={handleCameraScan}
              isActive={activeTab === 'camera' && !loading}
            />
            <p className="text-neutral-400 text-[10px] mt-4 text-center">
              Align team QR badge within camera viewfinder for instant lookup.
            </p>
          </div>
        )}

        {/* Manual Search Form */}
        {!team && !lookupError && activeTab === 'manual' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleManualSearch(manualQuery);
              }}
              className="p-6 rounded-3xl border border-white/10 bg-[#12121c] space-y-4"
            >
              <div>
                <label className="block text-neutral-400 uppercase text-[10px] tracking-wider mb-1">
                  Team ID, Name, Mobile, or Email
                </label>
                <input
                  type="text"
                  value={manualQuery}
                  onChange={(e) => setManualQuery(e.target.value)}
                  placeholder="e.g. HACKX-001, Nitish, 9876543210, or email@college.edu"
                  required
                  className="w-full px-4 py-3 rounded-xl bg-black/50 border border-white/15 text-white text-sm focus:outline-none focus:border-primary"
                />
              </div>
              <button
                type="submit"
                disabled={loading || !manualQuery.trim()}
                className="w-full py-3 rounded-xl bg-primary text-black font-bold flex items-center justify-center gap-2"
              >
                <Search className="w-4 h-4" />
                Search Participant / Team
              </button>
            </form>

            {searchResults.length > 1 && (
              <div className="p-4 rounded-2xl border border-white/10 bg-[#12121c] space-y-2">
                <div className="text-[11px] uppercase tracking-wider text-neutral-400 px-1">
                  Select Matching Team ({searchResults.length})
                </div>
                <div className="space-y-2">
                  {searchResults.map((item) => (
                    <button
                      key={item._id || item.teamId}
                      type="button"
                      onClick={() => handleLookup(item.teamId)}
                      className="w-full text-left p-3.5 rounded-xl border border-white/10 bg-black/40 hover:border-primary transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-primary font-bold">{item.teamId}</span>
                          <span className="text-white font-semibold truncate">{item.teamName}</span>
                        </div>
                        <div className="text-[11px] text-neutral-400 truncate mt-0.5">
                          {(item.members || []).map((m: any) => m.name).join(', ')}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-1 rounded text-[10px] font-bold shrink-0 ${
                          item.checkedIn
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-white/10 text-neutral-300'
                        }`}
                      >
                        {item.checkedIn ? 'Checked In' : 'Pending'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Loading Spinner */}
        {loading && (
          <div className="p-12 text-center text-primary flex flex-col items-center justify-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin" />
            <span>Verifying team cryptographic credentials...</span>
          </div>
        )}

        {/* Error Card */}
        {lookupError && !loading && (
          <div className="p-6 rounded-3xl border border-red-500/30 bg-red-500/10 text-center space-y-4">
            <XCircle className="w-10 h-10 text-red-400 mx-auto" />
            <h2 className="text-base font-bold text-white">Verification Failed</h2>
            <p className="text-neutral-300 text-xs">{lookupError}</p>
            <button
              onClick={() => {
                setLookupError(null);
                setTeam(null);
                setScannedToken(null);
              }}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold"
            >
              Scan Again
            </button>
          </div>
        )}

        {/* Result Card: Team Verified */}
        {team && !loading && (
          <div
            className={`p-6 sm:p-8 rounded-3xl border shadow-2xl space-y-6 ${
              isAlreadyCheckedIn
                ? 'border-amber-400/50 bg-[#181610]'
                : 'border-emerald-500/50 bg-[#0e1713]'
            }`}
          >
            {/* Status Header Banner */}
            {isAlreadyCheckedIn ? (
              <div className="p-3.5 rounded-xl border border-amber-400/40 bg-amber-400/10 flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0" />
                <div className="text-xs">
                  <span className="font-bold text-amber-400 block">Already Checked In!</span>
                  <span className="text-neutral-300 text-[11px] block mt-0.5">
                    Verified at{' '}
                    {checkedInAt ? new Date(checkedInAt).toLocaleTimeString() : 'Earlier'}
                    {checkedInBy?.name ? ` by ${checkedInBy.name}` : ''}.
                  </span>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                <div className="text-xs">
                  <span className="font-bold text-emerald-400 block">Valid Pass Verified</span>
                  <span className="text-neutral-300 text-[11px] block mt-0.5">
                    Ready to confirm attendance.
                  </span>
                </div>
              </div>
            )}

            {/* Team Info */}
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div>
                <span className="text-[10px] text-neutral-400 uppercase tracking-wider block">
                  Team Name & Track
                </span>
                <h2 className="text-lg font-black text-white">{team.teamName}</h2>
                <span className="text-primary text-xs font-semibold">{team.track}</span>
              </div>
              <div className="text-right font-mono">
                <span className="text-[10px] text-neutral-400 uppercase tracking-wider block">
                  Team ID
                </span>
                <span className="text-xl font-black text-white">{team.teamId}</span>
              </div>
            </div>

            {activeCheckpoint ? (
              <div className="space-y-4">
                {!isAlreadyCheckedIn ? (
                  <div className="p-4 rounded-xl border border-red-500/40 bg-red-500/10 text-red-200 text-xs">
                    This team has not completed Gate Check-In yet. Switch to Gate Check-In first.
                  </div>
                ) : teamRedemptions[activeCheckpoint.key] ? (
                  <div className="p-4 rounded-xl border border-amber-400/40 bg-amber-400/10 text-amber-200 space-y-1">
                    <p className="font-bold text-amber-300">Already Redeemed!</p>
                    <p className="text-[11px]">
                      Issued {teamRedemptions[activeCheckpoint.key].redeemedCount} unit(s) at{' '}
                      {new Date(teamRedemptions[activeCheckpoint.key].redeemedAt).toLocaleString(
                        'en-IN',
                        { timeZone: 'Asia/Kolkata' }
                      )}{' '}
                      by {teamRedemptions[activeCheckpoint.key].redeemedByName}.
                    </p>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-200 space-y-1">
                    <p className="font-bold text-emerald-300">Eligible: {activeCheckpoint.label}</p>
                    <p className="text-[11px]">
                      Entitlement:{' '}
                      <strong>
                        {activeCheckpoint.mode === 'per_team'
                          ? '1 kit / pack (per team)'
                          : `${presentMemberIds.length > 0 ? presentMemberIds.length : team.members?.length || 1} serving(s) (per present member)`}
                      </strong>
                    </p>
                  </div>
                )}

                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      clearResetTimer();
                      setTeam(null);
                      setScannedToken(null);
                      setLookupError(null);
                      setConfirming(false);
                    }}
                    className="w-1/3 py-3 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white font-bold"
                  >
                    Scan Next
                  </button>
                  <button
                    type="button"
                    onClick={handleRedeemCheckpoint}
                    disabled={
                      confirming ||
                      !isAlreadyCheckedIn ||
                      Boolean(teamRedemptions[activeCheckpoint.key])
                    }
                    className="w-2/3 py-3 rounded-xl bg-primary text-black font-extrabold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-40"
                  >
                    {confirming ? 'Redeeming...' : `Redeem ${activeCheckpoint.label}`}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Optional Table / Bay Assignment */}
                <div>
                  <label
                    htmlFor="desk-table-number"
                    className="block text-neutral-400 text-[10px] uppercase tracking-wider mb-1"
                  >
                    Table / Bay Number (Optional)
                  </label>
                  <input
                    id="desk-table-number"
                    type="text"
                    maxLength={30}
                    value={tableNumber}
                    onChange={(e) => setTableNumber(e.target.value)}
                    placeholder="e.g. Bay A-12"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-white text-xs focus:outline-none focus:border-primary"
                  />
                </div>

            {/* Member Attendance Checklist */}
            <div className="space-y-3">
              <span className="block text-neutral-400 text-xs font-semibold">
                Mark Member Physical Attendance (tick present):
              </span>

              <div className="space-y-2">
                {team.members?.map((m: any) => {
                  const isPresent = presentMemberIds.includes(m._id);
                  return (
                    <div
                      key={m._id}
                      onClick={() => toggleMemberPresent(m._id)}
                      className={`p-3.5 rounded-xl border cursor-pointer select-none flex items-center justify-between transition-all ${
                        isPresent
                          ? 'border-primary/50 bg-primary/10 text-white'
                          : 'border-white/10 bg-black/40 text-neutral-500'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-xs">{m.name}</span>
                          {m.isLeader && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-primary/20 text-primary font-bold">
                              Leader
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-neutral-400 block mt-0.5">
                          {m.college} • {m.department} (Year {m.year}) {m.registerNumber ? `• Reg: ${m.registerNumber}` : ''}
                        </span>
                        {m.phone && (
                          <span className="text-[10px] text-neutral-500 block">
                            Phone: {m.phone}
                          </span>
                        )}
                      </div>

                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                          isPresent
                            ? 'bg-primary border-primary text-black'
                            : 'border-white/20 bg-transparent'
                        }`}
                      >
                        {isPresent && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Payment Verification Gate */}
            {(team.paymentStatus === 'pending' || team.paymentStatus === 'rejected') && (
              <div className="p-3.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-200 space-y-2">
                <div className="font-bold uppercase text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400" />
                  <span>
                    Payment {team.paymentStatus.toUpperCase()} (INR {team.paymentAmount || 0}): Check-In Blocked
                  </span>
                </div>
                <p className="text-[11px] text-red-200/80">
                  This team&apos;s UPI payment has not been verified by an admin yet.
                </p>
                {staffInfo?.role === 'admin' && (
                  <label className="flex items-center gap-2 pt-1 cursor-pointer text-xs text-amber-300 font-bold">
                    <input
                      type="checkbox"
                      checked={adminOverride}
                      onChange={(e) => setAdminOverride(e.target.checked)}
                      className="w-4 h-4 accent-amber-400"
                    />
                    <span>Admin Override: Allow check-in without verified payment (audit logged)</span>
                  </label>
                )}
              </div>
            )}

            {presentMemberIds.length === 0 && (
              <div
                role="alert"
                className="p-3 rounded-xl border border-amber-400/40 bg-amber-400/10 text-amber-300 text-xs flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Select at least one team member to confirm check-in.</span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  clearResetTimer();
                  setTeam(null);
                  setScannedToken(null);
                  setLookupError(null);
                  setAdminOverride(false);
                  setConfirming(false);
                }}
                className="w-1/3 py-3 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white font-bold"
              >
                Scan Next
              </button>
              <button
                type="button"
                onClick={handleConfirmCheckin}
                disabled={
                  confirming ||
                  ((team.paymentStatus === 'pending' || team.paymentStatus === 'rejected') &&
                    !(staffInfo?.role === 'admin' && adminOverride))
                }
                className="w-2/3 py-3 rounded-xl bg-primary text-black font-extrabold flex items-center justify-center gap-2 hover:opacity-90 shadow-lg shadow-primary/25 disabled:opacity-40"
              >
                {confirming ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Recording...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    {isAlreadyCheckedIn ? 'Update Attendance' : 'Confirm Check-in'}
                  </>
                )}
              </button>
            </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function CheckinDeskPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#070913] flex items-center justify-center text-emerald-400 font-mono text-xs">
          Loading desk scanner...
        </div>
      }
    >
      <CheckinDeskContent />
    </Suspense>
  );
}
