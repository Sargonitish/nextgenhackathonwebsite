'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  QrCode,
  Users,
  LayoutDashboard,
  User,
  LogOut,
  Shield,
  Loader2,
  CreditCard,
  Award,
  Menu,
  X,
  Scale,
  HandHelping,
} from 'lucide-react';

interface OrganizerProfile {
  id: string;
  name: string;
  username: string;
  duty: string;
  status: string;
  permissions: {
    checkin: boolean;
    viewTeams: boolean;
    viewContacts: boolean;
    managePayments?: boolean;
    manageCertificates?: boolean;
    judgeProjects?: boolean;
  };
}

function OrganizerPortalShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [profile, setProfile] = useState<OrganizerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    fetch('/api/organizer/profile')
      .then((res) => {
        if (!res.ok) {
          router.replace('/organizer/login');
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (data?.organizer) {
          setProfile(data.organizer);
        }
      })
      .catch(() => {
        router.replace('/organizer/login');
      })
      .finally(() => setLoading(false));
  }, [router]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname, searchParams]);

  const handleLogout = async () => {
    try {
      await fetch('/api/organizer/auth/logout', { method: 'POST' });
      router.push('/organizer/login');
      router.refresh();
    } catch {
      router.push('/organizer/login');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#07090f] text-slate-100 flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-cyan-400" />
      </div>
    );
  }

  const canCheckin = profile?.permissions?.checkin ?? true;
  const canViewTeams = profile?.permissions?.viewTeams ?? true;
  const canManagePayments = Boolean(profile?.permissions?.managePayments);
  const canManageCertificates = Boolean(profile?.permissions?.manageCertificates);
  const canJudgeProjects = Boolean(profile?.permissions?.judgeProjects);
  const isPendingPaymentsTab =
    pathname === '/organizer/teams' && searchParams.get('paymentStatus') === 'pending';

  const navLinks = [
    {
      label: 'Ops Dashboard',
      href: '/organizer',
      icon: LayoutDashboard,
      active: pathname === '/organizer',
      show: true,
    },
    {
      label: 'Participant Roster',
      href: '/organizer/teams',
      icon: Users,
      active: pathname === '/organizer/teams' && !isPendingPaymentsTab,
      show: canViewTeams,
    },
    {
      label: 'Payment Approvals',
      href: '/organizer/teams?paymentStatus=pending',
      icon: CreditCard,
      active: isPendingPaymentsTab,
      show: canManagePayments && canViewTeams,
    },
    {
      label: 'Certificates',
      href: '/organizer/certificates',
      icon: Award,
      active: pathname === '/organizer/certificates',
      show: canManageCertificates,
    },
    {
      label: 'Judge Projects',
      href: '/judge',
      icon: Scale,
      active: pathname === '/judge',
      show: canJudgeProjects,
    },
    {
      label: 'Desk QR Scanner',
      href: '/checkin?from=/organizer',
      icon: QrCode,
      active: pathname === '/checkin',
      highlight: true,
      show: canCheckin,
    },
    {
      label: 'Help Queue',
      href: '/organizer/help',
      icon: HandHelping,
      active: pathname === '/organizer/help',
      show: true,
    },
    {
      label: 'My Account',
      href: '/organizer/profile',
      icon: User,
      active: pathname === '/organizer/profile',
      show: true,
    },
  ].filter((item) => item.show);

  return (
    <div className="min-h-screen bg-navy text-offwhite flex flex-col lg:flex-row selection:bg-signal/30">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-[#12141C] border-r border-rule">
        <div className="px-5 py-5 border-b border-rule flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-signal/15 border border-signal/35 flex items-center justify-center text-signal">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <div className="font-mono font-bold text-sm tracking-tight text-offwhite">
              HACKX <span className="text-signal">CREW</span>
            </div>
            <div className="text-[10px] font-mono text-muted uppercase tracking-wider">
              Operations Console
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Organizer navigation">
          {navLinks.map((link) => {
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors min-h-[44px] ${
                  link.active
                    ? 'bg-white/10 text-white border border-white/15'
                    : link.highlight
                      ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/20'
                      : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{link.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-rule space-y-3">
          {profile && (
            <div className="px-3 py-2.5 rounded-xl bg-white/[0.03] border border-rule">
              <div className="text-xs font-semibold text-offwhite truncate">{profile.name}</div>
              <div className="text-[11px] font-mono text-signal truncate">@{profile.username}</div>
              <div className="text-[10px] font-mono text-muted uppercase mt-1">
                {profile.duty.replace('_', ' ')}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-rose-500/15 border border-white/10 hover:border-rose-500/30 text-xs font-medium text-slate-300 hover:text-rose-300 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-40 bg-[#12141C] border-b border-rule">
        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <Link href="/organizer" className="flex items-center gap-2 font-mono font-bold text-offwhite text-sm">
            <div className="w-7 h-7 rounded-lg bg-signal/15 border border-signal/35 flex items-center justify-center text-signal">
              <Shield className="w-4 h-4" />
            </div>
            <span>HACKX <span className="text-signal">CREW</span></span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign Out"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/[0.04] border border-white/10 text-slate-300 hover:text-rose-300"
            >
              <LogOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/[0.04] border border-white/10 text-slate-200"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav className="px-4 pb-4 pt-2 border-t border-white/10 space-y-1.5" aria-label="Mobile organizer navigation">
            {navLinks.map((link) => {
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium min-h-[44px] ${
                    link.active
                      ? 'bg-white/10 text-white border border-white/15'
                      : 'text-slate-300 hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </nav>
        )}
      </header>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
          {children}
        </main>
        <footer className="border-t border-white/10 py-4 px-6 text-center text-[11px] font-mono text-slate-500">
          HACKX Operations Portal: Organizer Session Active
        </footer>
      </div>
    </div>
  );
}

export default function OrganizerPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#07090f] text-slate-100 flex items-center justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-cyan-400" />
        </div>
      }
    >
      <OrganizerPortalShell>{children}</OrganizerPortalShell>
    </Suspense>
  );
}
