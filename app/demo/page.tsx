'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  ExternalLink,
  IndianRupee,
  QrCode,
  ScanLine,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';

interface DemoMember {
  name: string;
  email: string;
  phone: string;
  college: string;
  isLeader: boolean;
  present: boolean;
}

interface DemoTeam {
  teamId: string;
  teamName: string;
  track: string;
  paymentStatus: 'free' | 'pending' | 'verified' | 'rejected';
  paymentAmount: number;
  paymentRef: string;
  checkedIn: boolean;
  members: DemoMember[];
}

const INITIAL_TEAMS: DemoTeam[] = [
  {
    teamId: 'HACKX-001',
    teamName: 'Agent Force',
    track: 'Autonomous AI & Intelligent Agents',
    paymentStatus: 'verified',
    paymentAmount: 200,
    paymentRef: '412800912345',
    checkedIn: true,
    members: [
      {
        name: 'Aarav Sharma',
        email: 'aarav.demo@college.edu',
        phone: '9876500101',
        college: 'Tagore Engineering College',
        isLeader: true,
        present: true,
      },
      {
        name: 'Priya Nair',
        email: 'priya.demo@college.edu',
        phone: '9876500102',
        college: 'Tagore Engineering College',
        isLeader: false,
        present: true,
      },
      {
        name: 'Karthik Raj',
        email: 'karthik.demo@college.edu',
        phone: '9876500103',
        college: 'Tagore Engineering College',
        isLeader: false,
        present: false,
      },
    ],
  },
  {
    teamId: 'HACKX-002',
    teamName: 'ZeroTrust Labs',
    track: 'FinTech & Digital Trust',
    paymentStatus: 'pending',
    paymentAmount: 200,
    paymentRef: '412890345612',
    checkedIn: false,
    members: [
      {
        name: 'Meera Krishnan',
        email: 'meera.demo@college.edu',
        phone: '9876500201',
        college: 'SSN College of Engineering',
        isLeader: true,
        present: false,
      },
      {
        name: 'Rohan Verma',
        email: 'rohan.demo@college.edu',
        phone: '9876500202',
        college: 'SSN College of Engineering',
        isLeader: false,
        present: false,
      },
    ],
  },
  {
    teamId: 'HACKX-003',
    teamName: 'PulseGrid',
    track: 'HealthTech & Sustainability',
    paymentStatus: 'free',
    paymentAmount: 0,
    paymentRef: '',
    checkedIn: false,
    members: [
      {
        name: 'Divya Menon',
        email: 'divya.demo@college.edu',
        phone: '9876500301',
        college: 'SRM Institute of Science',
        isLeader: true,
        present: false,
      },
      {
        name: 'Arjun Patel',
        email: 'arjun.demo@college.edu',
        phone: '9876500302',
        college: 'SRM Institute of Science',
        isLeader: false,
        present: false,
      },
    ],
  },
  {
    teamId: 'HACKX-004',
    teamName: 'MeshCraft',
    track: 'Open Innovation',
    paymentStatus: 'rejected',
    paymentAmount: 200,
    paymentRef: '99110022',
    checkedIn: false,
    members: [
      {
        name: 'Sneha Reddy',
        email: 'sneha.demo@college.edu',
        phone: '9876500401',
        college: 'VIT Chennai',
        isLeader: true,
        present: false,
      },
      {
        name: 'Vikram Das',
        email: 'vikram.demo@college.edu',
        phone: '9876500402',
        college: 'VIT Chennai',
        isLeader: false,
        present: false,
      },
    ],
  },
];

const REPO_URL = 'https://github.com/Sargonitish/nextgenhackathonwebsite';

export default function InteractiveDemoPage() {
  const [activeTab, setActiveTab] = useState<'roster' | 'checkin' | 'certificates'>('roster');
  const [teams, setTeams] = useState<DemoTeam[]>(INITIAL_TEAMS);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('HACKX-002');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [checkinQuery, setCheckinQuery] = useState('');
  const [scannedTeamId, setScannedTeamId] = useState<string | null>('HACKX-001');
  const [adminOverride, setAdminOverride] = useState(false);

  const filteredTeams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return teams.filter((t) => {
      if (filterStatus !== 'all' && t.paymentStatus !== filterStatus) return false;
      if (!q) return true;
      return (
        t.teamId.toLowerCase().includes(q) ||
        t.teamName.toLowerCase().includes(q) ||
        t.track.toLowerCase().includes(q) ||
        t.members.some(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            m.email.toLowerCase().includes(q) ||
            m.phone.includes(q)
        )
      );
    });
  }, [teams, filterStatus, searchQuery]);

  const selectedTeam = teams.find((t) => t.teamId === selectedTeamId) || teams[0];
  const scannedTeam = teams.find((t) => t.teamId === scannedTeamId) || null;

  const updatePaymentStatus = (teamId: string, status: 'verified' | 'rejected') => {
    setTeams((prev) =>
      prev.map((t) => (t.teamId === teamId ? { ...t, paymentStatus: status } : t))
    );
  };

  const toggleMemberPresence = (teamId: string, memberEmail: string) => {
    setTeams((prev) =>
      prev.map((t) => {
        if (t.teamId !== teamId) return t;
        const nextMembers = t.members.map((m) =>
          m.email === memberEmail ? { ...m, present: !m.present } : m
        );
        return {
          ...t,
          members: nextMembers,
          checkedIn: nextMembers.some((m) => m.present),
        };
      })
    );
  };

  const handleCheckinSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = checkinQuery.trim().toLowerCase();
    if (!q) return;
    const match = teams.find(
      (t) =>
        t.teamId.toLowerCase().includes(q) ||
        t.teamName.toLowerCase().includes(q) ||
        t.members.some(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            m.email.toLowerCase().includes(q) ||
            m.phone.includes(q)
        )
    );
    if (match) {
      setScannedTeamId(match.teamId);
      setAdminOverride(false);
    }
  };

  const stats = {
    total: teams.length,
    verified: teams.filter((t) => t.paymentStatus === 'verified' || t.paymentStatus === 'free').length,
    pending: teams.filter((t) => t.paymentStatus === 'pending').length,
    checkedIn: teams.filter((t) => t.checkedIn).length,
  };

  return (
    <div className="min-h-screen bg-[#0A0B0F] text-offwhite font-inter">
      {/* Top Demo Banner */}
      <div className="border-b border-rule bg-[#12141C]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="px-2 py-0.5 bg-signal text-[#0A0B0F] font-mono font-bold uppercase tracking-wider">
              Read-Only Sandbox
            </span>
            <span className="text-muted">
              Sample teams only. Interactions stay in your browser and never modify live data.
            </span>
          </div>
          <div className="flex items-center gap-4 font-mono">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-offwhite hover:text-signal"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back to Event</span>
            </Link>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-signal hover:underline"
            >
              <span>Deploy Your Own</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-8 sm:py-12 space-y-8">
        <header className="space-y-2 max-w-3xl">
          <p className="font-mono text-xs uppercase tracking-widest text-signal">
            HackX Operations Preview
          </p>
          <h1 className="font-grotesk text-3xl sm:text-5xl font-bold tracking-tight text-offwhite">
            Explore the Organizer, Check-In &amp; Certificate Tools
          </h1>
          <p className="text-sm sm:text-base text-muted leading-relaxed">
            Try the staff workflows that replace Google Forms, spreadsheets, and ad-hoc scripts without needing staff credentials or cloning the repository.
          </p>
        </header>

        {/* Live Summary Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="border border-rule bg-[#12141C] p-4">
            <p className="font-mono text-[11px] uppercase text-muted">Sample Teams</p>
            <p className="font-grotesk text-2xl font-bold mt-1">{stats.total}</p>
          </div>
          <div className="border border-rule bg-[#12141C] p-4">
            <p className="font-mono text-[11px] uppercase text-muted">Cleared Passes</p>
            <p className="font-grotesk text-2xl font-bold text-emerald-400 mt-1">{stats.verified}</p>
          </div>
          <div className="border border-rule bg-[#12141C] p-4">
            <p className="font-mono text-[11px] uppercase text-muted">Pending UPI Review</p>
            <p className="font-grotesk text-2xl font-bold text-amber-400 mt-1">{stats.pending}</p>
          </div>
          <div className="border border-rule bg-[#12141C] p-4">
            <p className="font-mono text-[11px] uppercase text-muted">Checked In</p>
            <p className="font-grotesk text-2xl font-bold text-signal mt-1">{stats.checkedIn}</p>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-rule pb-4">
          <button
            type="button"
            onClick={() => setActiveTab('roster')}
            className={`min-h-[44px] px-4 font-mono text-xs uppercase tracking-wider font-bold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
              activeTab === 'roster'
                ? 'bg-signal text-[#0A0B0F] border-signal'
                : 'bg-[#12141C] text-offwhite border-rule hover:border-signal'
            }`}
          >
            <Users className="w-4 h-4" aria-hidden="true" />
            <span>1. Roster &amp; UPI Verification</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('checkin')}
            className={`min-h-[44px] px-4 font-mono text-xs uppercase tracking-wider font-bold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
              activeTab === 'checkin'
                ? 'bg-signal text-[#0A0B0F] border-signal'
                : 'bg-[#12141C] text-offwhite border-rule hover:border-signal'
            }`}
          >
            <ScanLine className="w-4 h-4" aria-hidden="true" />
            <span>2. Registration Desk QR Check-In</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('certificates')}
            className={`min-h-[44px] px-4 font-mono text-xs uppercase tracking-wider font-bold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
              activeTab === 'certificates'
                ? 'bg-signal text-[#0A0B0F] border-signal'
                : 'bg-[#12141C] text-offwhite border-rule hover:border-signal'
            }`}
          >
            <Award className="w-4 h-4" aria-hidden="true" />
            <span>3. Certificate Studio &amp; QR Verify</span>
          </button>
        </div>

        {/* TAB 1: ROSTER & PAYMENT VERIFICATION */}
        {activeTab === 'roster' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 border border-rule bg-[#12141C] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-muted absolute left-3 top-3" aria-hidden="true" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search team ID, name, member, or phone..."
                    className="w-full min-h-[40px] pl-9 pr-3 bg-[#0A0B0F] border border-rule text-sm text-offwhite focus:outline-none focus:border-signal"
                  />
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  {(['all', 'pending', 'verified', 'rejected'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setFilterStatus(st)}
                      className={`min-h-[40px] px-3 font-mono text-[11px] uppercase border cursor-pointer ${
                        filterStatus === st
                          ? 'border-signal text-signal bg-signal/10'
                          : 'border-rule text-muted hover:text-offwhite'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-rule border-t border-rule">
                {filteredTeams.map((team) => {
                  const isSelected = team.teamId === selectedTeam?.teamId;
                  return (
                    <button
                      key={team.teamId}
                      type="button"
                      onClick={() => setSelectedTeamId(team.teamId)}
                      className={`w-full text-left py-3.5 px-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isSelected ? 'bg-signal/10' : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-signal font-bold">
                            {team.teamId}
                          </span>
                          <span className="font-semibold text-sm text-offwhite truncate">
                            {team.teamName}
                          </span>
                        </div>
                        <p className="text-xs text-muted truncate mt-0.5">
                          {team.track} / {team.members.length} members
                        </p>
                      </div>
                      <span
                        className={`font-mono text-[10px] uppercase px-2 py-0.5 border shrink-0 ${
                          team.paymentStatus === 'verified' || team.paymentStatus === 'free'
                            ? 'border-emerald-500/40 text-emerald-400 bg-emerald-500/10'
                            : team.paymentStatus === 'pending'
                              ? 'border-amber-500/40 text-amber-400 bg-amber-500/10'
                              : 'border-red-500/40 text-red-400 bg-red-500/10'
                        }`}
                      >
                        {team.paymentStatus}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedTeam && (
              <div className="lg:col-span-5 border border-rule bg-[#12141C] p-5 space-y-5">
                <div className="flex items-start justify-between gap-3 border-b border-rule pb-4">
                  <div>
                    <p className="font-mono text-xs text-signal font-bold">
                      {selectedTeam.teamId}
                    </p>
                    <h2 className="font-grotesk text-xl font-bold mt-0.5">
                      {selectedTeam.teamName}
                    </h2>
                    <p className="text-xs text-muted mt-0.5">{selectedTeam.track}</p>
                  </div>
                  <span className="font-mono text-xs px-2.5 py-1 border border-rule bg-[#0A0B0F] uppercase">
                    {selectedTeam.paymentStatus}
                  </span>
                </div>

                <div className="space-y-2">
                  <p className="font-mono text-[11px] uppercase text-muted">
                    UPI Payment Verification
                  </p>
                  <div className="p-3.5 border border-rule bg-[#0A0B0F] space-y-2 text-xs font-mono">
                    <div className="flex justify-between">
                      <span className="text-muted">Amount</span>
                      <span className="text-offwhite font-bold inline-flex items-center gap-0.5">
                        <IndianRupee className="w-3.5 h-3.5" aria-hidden="true" />
                        {selectedTeam.paymentAmount}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">UTR Reference</span>
                      <span className="text-signal">
                        {selectedTeam.paymentRef || 'Free Tier'}
                      </span>
                    </div>
                  </div>

                  {selectedTeam.paymentStatus !== 'free' && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => updatePaymentStatus(selectedTeam.teamId, 'verified')}
                        className="flex-1 min-h-[40px] px-3 bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25 font-mono text-xs font-bold uppercase inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        Verify &amp; Unlock QR
                      </button>
                      <button
                        type="button"
                        onClick={() => updatePaymentStatus(selectedTeam.teamId, 'rejected')}
                        className="flex-1 min-h-[40px] px-3 bg-red-500/15 border border-red-500/40 text-red-300 hover:bg-red-500/25 font-mono text-xs font-bold uppercase inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" aria-hidden="true" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-2 border-t border-rule pt-4">
                  <p className="font-mono text-[11px] uppercase text-muted">
                    Roster ({selectedTeam.members.length} members)
                  </p>
                  <div className="space-y-2">
                    {selectedTeam.members.map((m) => (
                      <div
                        key={m.email}
                        className="p-3 border border-rule bg-[#0A0B0F] text-xs space-y-0.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-offwhite">
                            {m.name} {m.isLeader ? '(Leader)' : ''}
                          </span>
                          <span className="font-mono text-[10px] text-muted">
                            {m.present ? 'Checked in' : 'Registered'}
                          </span>
                        </div>
                        <p className="font-mono text-[11px] text-muted">
                          {m.email} / {m.phone}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: REGISTRATION DESK QR CHECK-IN */}
        {activeTab === 'checkin' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 border border-rule bg-[#12141C] p-5 space-y-5">
              <div className="space-y-1">
                <h2 className="font-grotesk text-xl font-bold">Desk QR Scanner &amp; Search</h2>
                <p className="text-xs text-muted">
                  Simulate scanning a participant QR pass or search by Team ID, name, mobile, or email.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setScannedTeamId('HACKX-001');
                    setAdminOverride(false);
                  }}
                  className="min-h-[40px] px-3.5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <QrCode className="w-4 h-4" aria-hidden="true" />
                  Scan Verified (HACKX-001)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScannedTeamId('HACKX-002');
                    setAdminOverride(false);
                  }}
                  className="min-h-[40px] px-3.5 border border-rule bg-[#0A0B0F] text-offwhite hover:border-signal font-mono text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Clock className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  Scan Pending UPI (HACKX-002)
                </button>
              </div>

              <form onSubmit={handleCheckinSearch} className="space-y-2.5 pt-2 border-t border-rule">
                <label className="block font-mono text-[11px] uppercase text-muted">
                  Multi-Field Manual Lookup
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={checkinQuery}
                    onChange={(e) => setCheckinQuery(e.target.value)}
                    placeholder="Try HACKX-003, Meera, 9876500101..."
                    className="flex-1 min-h-[42px] px-3 bg-[#0A0B0F] border border-rule text-sm text-offwhite focus:outline-none focus:border-signal"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] px-4 border border-signal text-signal hover:bg-signal hover:text-[#0A0B0F] font-mono text-xs font-bold uppercase cursor-pointer"
                  >
                    Find
                  </button>
                </div>
              </form>
            </div>

            <div className="lg:col-span-7 border border-rule bg-[#12141C] p-5 space-y-4">
              {scannedTeam ? (
                <>
                  <div className="flex items-center justify-between border-b border-rule pb-4">
                    <div>
                      <p className="font-mono text-xs text-signal font-bold">
                        {scannedTeam.teamId}
                      </p>
                      <h3 className="font-grotesk text-2xl font-bold">
                        {scannedTeam.teamName}
                      </h3>
                    </div>
                    <span className="font-mono text-xs uppercase px-2.5 py-1 border border-rule bg-[#0A0B0F]">
                      Payment: {scannedTeam.paymentStatus}
                    </span>
                  </div>

                  {(scannedTeam.paymentStatus === 'pending' ||
                    scannedTeam.paymentStatus === 'rejected') &&
                  !adminOverride ? (
                    <div className="p-5 border border-red-500/40 bg-red-500/10 space-y-3">
                      <div className="flex items-center gap-2 text-red-300 font-mono text-xs font-bold uppercase">
                        <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                        <span>Check-In Blocked: Payment Unverified</span>
                      </div>
                      <p className="text-xs text-offwhite/85 leading-relaxed">
                        In production, unpaid or pending teams cannot check in until Finance verifies their UPI receipt in Tab 1 (or a Super Admin logs an audit override).
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setActiveTab('roster')}
                          className="min-h-[40px] px-3.5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase cursor-pointer"
                        >
                          Go Verify in Tab 1
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdminOverride(true)}
                          className="min-h-[40px] px-3.5 border border-rule text-offwhite font-mono text-xs uppercase cursor-pointer"
                        >
                          Simulate Admin Override
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="font-mono text-xs text-emerald-400 inline-flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        <span>Pass cleared. Tap members below to mark attendance:</span>
                      </p>
                      <div className="space-y-2">
                        {scannedTeam.members.map((m) => (
                          <button
                            key={m.email}
                            type="button"
                            onClick={() => toggleMemberPresence(scannedTeam.teamId, m.email)}
                            className={`w-full min-h-[52px] px-4 py-3 border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                              m.present
                                ? 'border-emerald-500/50 bg-emerald-500/10'
                                : 'border-rule bg-[#0A0B0F] hover:border-signal'
                            }`}
                          >
                            <div>
                              <p className="text-sm font-semibold text-offwhite">
                                {m.name} {m.isLeader ? '(Leader)' : ''}
                              </p>
                              <p className="font-mono text-[11px] text-muted">{m.college}</p>
                            </div>
                            <span
                              className={`font-mono text-xs uppercase font-bold ${
                                m.present ? 'text-emerald-400' : 'text-muted'
                              }`}
                            >
                              {m.present ? 'Present' : 'Mark Present'}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm text-muted">Select or scan a team on the left.</p>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: CERTIFICATE GENERATOR & QR VERIFY */}
        {activeTab === 'certificates' && (
          <div className="border border-rule bg-[#12141C] p-6 sm:p-8 space-y-5">
            <div className="space-y-2 max-w-2xl">
              <h2 className="font-grotesk text-2xl font-bold">
                Live Certificate Canvas &amp; 128-Bit QR Verification
              </h2>
              <p className="text-sm text-muted leading-relaxed">
                HackX renders high-DPI PNG and aspect-matched PDF certificates directly in the browser with custom name/college/track placement and HMAC-signed QR codes. Open the Certificate Portal in sample mode to test live rendering and downloads without a real registration.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/certificate?demo=1"
                className="min-h-[44px] px-5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-90"
              >
                <Award className="w-4 h-4" aria-hidden="true" />
                <span>Open Live Sample Certificate</span>
              </Link>
              <Link
                href="/live"
                className="min-h-[44px] px-5 border border-rule bg-[#0A0B0F] text-offwhite hover:border-signal font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
              >
                <span>Open Auditorium Stage Timer</span>
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
