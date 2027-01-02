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
  Scale,
  HandHelping,
  type LucideIcon,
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

interface OrgNavItem {
  label: string;
  shortLabel: string;
  href: string;
  icon: LucideIcon;
  active: boolean;
  highlight?: boolean;
  show: boolean;
  mobilePriority?: number;
}

function OrganizerPortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [profile, setProfile] = useState<OrganizerProfile | null>(null);
  const [loading, setLoading] = useState(true);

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
      <div className="portal-shell min-h-screen flex items-center justify-center gap-2 text-sm text-[var(--portal-label-2)]">
        <Loader2 className="w-5 h-5 animate-spin text-[var(--portal-accent-text)]" />
        <span>Loading crew workspace...</span>
      </div>
    );
  }

  if (!profile) {
    return null;
  }

  const canCheckin = profile?.permissions?.checkin ?? true;
  const canViewTeams = profile?.permissions?.viewTeams ?? true;
  const canManagePayments = Boolean(profile?.permissions?.managePayments);
  const canManageCertificates = Boolean(profile?.permissions?.manageCertificates);
  const canJudgeProjects = Boolean(profile?.permissions?.judgeProjects);
  const isPendingPaymentsTab =
    pathname === '/organizer/teams' && searchParams.get('paymentStatus') === 'pending';

  const allLinks: OrgNavItem[] = [
    {
      label: 'Operations Home',
      shortLabel: 'Home',
      href: '/organizer',
      icon: LayoutDashboard,
      active: pathname === '/organizer',
      show: true,
      mobilePriority: 1,
    },
    {
      label: 'Participant Roster',
      shortLabel: 'Roster',
      href: '/organizer/teams',
      icon: Users,
      active: pathname === '/organizer/teams' && !isPendingPaymentsTab,
      show: canViewTeams,
      mobilePriority: 2,
    },
    {
      label: 'Desk QR Scanner',
      shortLabel: 'Scan',
      href: '/checkin?from=/organizer',
      icon: QrCode,
      active: pathname === '/checkin',
      highlight: true,
      show: canCheckin,
      mobilePriority: 3,
    },
    {
      label: 'Help Queue',
      shortLabel: 'Help',
      href: '/organizer/help',
      icon: HandHelping,
      active: pathname === '/organizer/help',
      show: true,
      mobilePriority: 4,
    },
    {
      label: 'Payment Approvals',
      shortLabel: 'Payments',
      href: '/organizer/teams?paymentStatus=pending',
      icon: CreditCard,
      active: isPendingPaymentsTab,
      show: canManagePayments && canViewTeams,
      mobilePriority: 6,
    },
    {
      label: 'Certificates',
      shortLabel: 'Certs',
      href: '/organizer/certificates',
      icon: Award,
      active: pathname === '/organizer/certificates',
      show: canManageCertificates,
      mobilePriority: 7,
    },
    {
      label: 'Judge Projects',
      shortLabel: 'Judge',
      href: '/judge',
      icon: Scale,
      active: pathname === '/judge',
      show: canJudgeProjects,
      mobilePriority: 8,
    },
    {
      label: 'My Account',
      shortLabel: 'Account',
      href: '/organizer/profile',
      icon: User,
      active: pathname === '/organizer/profile',
      show: true,
      mobilePriority: 5,
    },
  ];

  const visibleLinks = allLinks.filter((item) => item.show);
  const workLinks = visibleLinks.filter((item) => item.href !== '/organizer/profile');
  const accountLink = visibleLinks.find((item) => item.href === '/organizer/profile');
  const mobileTabs = [...visibleLinks]
    .sort((a, b) => (a.mobilePriority ?? 99) - (b.mobilePriority ?? 99))
    .slice(0, 5);

  return (
    <div className="portal-shell min-h-screen flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[260px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-[var(--portal-surface)] border-r border-[var(--portal-hairline)]">
        <div className="px-4 py-4 border-b border-[var(--portal-hairline)] flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#EA580C]/15 border border-[#EA580C]/35 flex items-center justify-center text-[var(--portal-accent-text)]">
            <Shield className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-bold text-[15px] tracking-tight text-[var(--portal-label)] truncate">
              HackX Crew
            </div>
            <div className="text-[11px] text-[var(--portal-label-2)] truncate">
              Organizer Portal
            </div>
          </div>
        </div>

        <nav
          className="flex-1 px-3 py-4 space-y-5 overflow-y-auto"
          aria-label="Organizer navigation"
        >
          <div className="space-y-1">
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--portal-label-2)]">
              Operations
            </p>
            {workLinks.map((link) => {
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-colors min-h-[42px] ${
                    link.active
                      ? 'bg-[#EA580C]/14 text-[var(--portal-label)] border border-[#EA580C]/30'
                      : link.highlight
                        ? 'bg-emerald-500/10 text-[var(--portal-success)] border border-emerald-500/25 hover:bg-emerald-500/15'
                        : 'text-[var(--portal-label-2)] hover:text-[var(--portal-label)] hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      link.active ? 'text-[var(--portal-accent-text)]' : ''
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{link.label}</span>
                </Link>
              );
            })}
          </div>

          {accountLink && (
            <div className="space-y-1">
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--portal-label-2)]">
                Account
              </p>
              <Link
                href={accountLink.href}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-colors min-h-[42px] ${
                  accountLink.active
                    ? 'bg-[#EA580C]/14 text-[var(--portal-label)] border border-[#EA580C]/30'
                    : 'text-[var(--portal-label-2)] hover:text-[var(--portal-label)] hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <User
                  className={`w-4 h-4 shrink-0 ${
                    accountLink.active ? 'text-[var(--portal-accent-text)]' : ''
                  }`}
                  aria-hidden="true"
                />
                <span>{accountLink.label}</span>
              </Link>
            </div>
          )}
        </nav>

        <div className="p-3.5 border-t border-[var(--portal-hairline)] bg-[var(--portal-elevated)]/60 space-y-2.5">
          {profile && (
            <div className="px-2.5 py-1.5">
              <div className="text-[13px] font-semibold text-[var(--portal-label)] truncate">
                {profile.name}
              </div>
              <div className="text-xs font-mono text-[var(--portal-accent-text)] truncate">
                @{profile.username}
              </div>
              <div className="text-[11px] text-[var(--portal-label-2)] capitalize mt-0.5">
                {profile.duty.replace('_', ' ')}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full min-h-[40px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[var(--portal-elevated)] hover:bg-red-500/12 border border-[var(--portal-hairline-strong)] hover:border-red-500/35 text-[13px] font-medium text-[var(--portal-label-2)] hover:text-[var(--portal-danger)] transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Compact Translucent Top Header */}
      <header className="lg:hidden sticky top-0 z-40 portal-glass border-b border-[var(--portal-hairline)] px-4 py-3 flex items-center justify-between gap-3">
        <Link href="/organizer" className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#EA580C]/15 border border-[#EA580C]/35 flex items-center justify-center text-[var(--portal-accent-text)] shrink-0">
            <Shield className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="font-display font-bold text-[15px] text-[var(--portal-label)] block truncate">
              HackX Crew
            </span>
          </div>
        </Link>

        <button
          type="button"
          onClick={handleLogout}
          aria-label="Sign Out"
          className="min-h-[40px] px-3 rounded-xl bg-[var(--portal-elevated)] border border-[var(--portal-hairline-strong)] text-xs font-medium text-[var(--portal-label-2)] hover:text-[var(--portal-danger)] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </header>

      {/* Main Content Area (extra bottom padding on mobile for Tab Bar) */}
      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-28 lg:pb-10">
        <div className="max-w-6xl mx-auto">{children}</div>
      </main>

      {/* Mobile Bottom Tab Bar (Apple HIG Tab Bar: thumb-reachable, max 5 destinations) */}
      <nav
        aria-label="Organizer mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 portal-glass border-t border-[var(--portal-hairline)] portal-safe-bottom"
      >
        <div className="grid grid-cols-5 max-w-lg mx-auto px-1 pt-1.5">
          {mobileTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium transition-colors ${
                  tab.active
                    ? 'text-[var(--portal-accent-text)]'
                    : tab.highlight
                      ? 'text-[var(--portal-success)]'
                      : 'text-[var(--portal-label-2)] hover:text-[var(--portal-label)]'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{tab.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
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
        <div className="portal-shell min-h-screen flex items-center justify-center text-sm text-[var(--portal-label-2)]">
          Loading crew workspace...
        </div>
      }
    >
      <OrganizerPortalShell>{children}</OrganizerPortalShell>
    </Suspense>
  );
}
