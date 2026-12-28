'use client';

import { useState, useEffect, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  LayoutDashboard,
  Calendar,
  Timer,
  Palette,
  FileText,
  Users2,
  Code2,
  Clock,
  Trophy,
  BadgeDollarSign,
  Image as ImageIcon,
  HelpCircle,
  Megaphone,
  UserCheck,
  UserPlus,
  Sliders,
  ShieldAlert,
  QrCode,
  ExternalLink,
  LogOut,
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  Mail,
  Award,
  Medal,
  MessageSquare,
  FolderGit2,
  Scale,
  ListChecks,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import SelectDropdown from '@/components/shared/SelectDropdown';
import AdminCommandPalette, {
  type CommandPaletteItem,
} from '@/components/portal/AdminCommandPalette';
import { PortalStatusPill } from '@/components/portal/PortalPrimitives';

interface EventSummary {
  _id: string;
  name: string;
  slug: string;
  isActive: boolean;
  isArchived: boolean;
}

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: number | null;
  keywords?: string;
}

interface NavGroup {
  id: string;
  label: string;
  defaultOpen: boolean;
  items: NavItem[];
}

function AdminPanelContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const eventParam = searchParams.get('event');

  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [adminName, setAdminName] = useState('Admin');
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [pendingCount, setPendingCount] = useState<number>(0);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    operations: true,
    judging: true,
    cms: false,
    system: true,
  });

  useEffect(() => {
    async function loadContext() {
      try {
        const res = await fetch('/api/admin/context');
        if (res.status === 401 || res.status === 403) {
          router.replace('/admin/login');
          return;
        }
        const data = await res.json();
        setAdminName(data.admin?.name || 'Admin');
        setEvents(data.events || []);
        setPendingCount(data.pendingOrganizersCount || 0);

        const active = data.events?.find((e: EventSummary) => e.isActive);
        if (eventParam && data.events?.some((e: EventSummary) => e._id === eventParam)) {
          setSelectedEventId(eventParam);
        } else if (active) {
          setSelectedEventId(active._id);
        } else if (data.events?.length > 0) {
          setSelectedEventId(data.events[0]._id);
        }
      } catch (err) {
        console.error('Failed to load admin layout context:', err);
      }
    }
    loadContext();
  }, [router, eventParam]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navGroups: NavGroup[] = useMemo(
    () => [
      {
        id: 'operations',
        label: 'Live Operations',
        defaultOpen: true,
        items: [
          { label: 'Overview', href: '/admin', icon: LayoutDashboard, keywords: 'dashboard stats funnel' },
          { label: 'Registrations', href: '/admin/registrations', icon: UserCheck, keywords: 'teams payments csv table tents' },
          { label: 'Waitlist', href: '/admin/waitlist', icon: ListChecks, keywords: 'queue promote invite' },
          { label: 'QR Check-In Desk', href: '/checkin?from=/admin', icon: QrCode, keywords: 'scanner meals kits' },
          { label: 'Event Timer', href: '/admin/timer', icon: Timer, keywords: 'countdown live projector' },
          { label: 'Announcements', href: '/admin/announcements', icon: Megaphone, keywords: 'ticker marquee' },
        ],
      },
      {
        id: 'judging',
        label: 'Judging & Post-Event',
        defaultOpen: true,
        items: [
          { label: 'Submissions', href: '/admin/submissions', icon: FolderGit2, keywords: 'projects gallery github' },
          { label: 'Judging Studio', href: '/judging-admin', icon: Scale, keywords: 'rubric scores judges' },
          { label: 'Results', href: '/admin/results', icon: Medal, keywords: 'winners leaderboard' },
          { label: 'Certificates', href: '/certificates-admin', icon: Award, keywords: 'pdf png verify' },
          { label: 'Reviews', href: '/admin/reviews', icon: MessageSquare, keywords: 'feedback ratings' },
        ],
      },
      {
        id: 'cms',
        label: 'Event Website CMS',
        defaultOpen: false,
        items: [
          { label: 'Site Content', href: '/admin/content', icon: FileText, keywords: 'hero about rules venue' },
          { label: 'Tracks', href: '/admin/tracks', icon: Code2, keywords: 'themes problem statements' },
          { label: 'Schedule', href: '/admin/schedule', icon: Clock, keywords: 'timeline agenda' },
          { label: 'Prizes', href: '/admin/prizes', icon: Trophy, keywords: 'awards cash' },
          { label: 'Sponsors', href: '/admin/sponsors', icon: BadgeDollarSign, keywords: 'partners logos' },
          { label: 'Coordinators', href: '/admin/coordinators', icon: Users2, keywords: 'faculty student leads' },
          { label: 'Gallery', href: '/admin/gallery', icon: ImageIcon, keywords: 'photos' },
          { label: 'FAQs', href: '/admin/faqs', icon: HelpCircle, keywords: 'questions' },
          { label: 'Branding & Theme', href: '/admin/branding', icon: Palette, keywords: 'colors fonts logos' },
        ],
      },
      {
        id: 'system',
        label: 'Team & System',
        defaultOpen: true,
        items: [
          {
            label: 'Organizers',
            href: '/admin/organizers',
            icon: UserPlus,
            badge: pendingCount > 0 ? pendingCount : null,
            keywords: 'crew staff rbac permissions',
          },
          { label: 'Emails & Senders', href: '/admin/emails', icon: Mail, keywords: 'smtp templates reminders' },
          { label: 'Editions', href: '/admin/editions', icon: Calendar, keywords: 'archive clone year' },
          { label: 'Event Settings', href: '/admin/settings', icon: Sliders, keywords: 'upi payment webhooks gform checkpoints' },
          { label: 'Security & 2FA', href: '/admin/security', icon: ShieldAlert, keywords: 'totp password sessions logs' },
        ],
      },
    ],
    [pendingCount]
  );

  // Auto-expand the group that owns the current route so active location is always visible
  useEffect(() => {
    for (const group of navGroups) {
      const match = group.items.some((item) =>
        item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href.split('?')[0])
      );
      if (match) {
        setOpenGroups((prev) => (prev[group.id] ? prev : { ...prev, [group.id]: true }));
        break;
      }
    }
  }, [pathname, navGroups]);

  const buildHref = (rawHref: string) => {
    if (
      selectedEventId &&
      (rawHref.startsWith('/admin') ||
        rawHref === '/certificates-admin' ||
        rawHref === '/judging-admin')
    ) {
      return `${rawHref}?event=${selectedEventId}`;
    }
    return rawHref;
  };

  const commandItems: CommandPaletteItem[] = useMemo(
    () =>
      navGroups.flatMap((group) =>
        group.items.map((item) => ({
          label: item.label,
          group: group.label,
          href: buildHref(item.href),
          icon: item.icon,
          keywords: item.keywords,
        }))
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navGroups, selectedEventId]
  );

  const handleEventChange = (newId: string) => {
    setSelectedEventId(newId);
    const params = new URLSearchParams(searchParams.toString());
    params.set('event', newId);
    router.push(`${pathname}?${params.toString()}`);
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/admin/auth/logout', { method: 'POST' });
      toast.success('Signed out');
      router.replace('/admin/login');
    } catch {
      router.replace('/admin/login');
    }
  };

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const selectedEvent = events.find((e) => e._id === selectedEventId);

  return (
    <div className="portal-shell min-h-screen flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <div className="lg:hidden sticky top-0 z-40 portal-glass border-b border-[var(--portal-hairline)] px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation sidebar"
            className="min-h-[40px] min-w-[40px] rounded-xl border border-[var(--portal-hairline-strong)] bg-[var(--portal-elevated)] text-[var(--portal-label)] flex items-center justify-center cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <div className="min-w-0">
            <span className="font-display font-bold text-[15px] text-[var(--portal-label)] block truncate">
              HackX Admin
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          aria-label="Open Quick Jump search"
          className="min-h-[40px] px-3 rounded-xl border border-[var(--portal-hairline-strong)] bg-[var(--portal-elevated)] text-[var(--portal-label-2)] hover:text-[var(--portal-label)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Search className="w-4 h-4" aria-hidden="true" />
          <span>Jump</span>
        </button>
      </div>

      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 z-50 lg:z-30 h-screen w-[268px] shrink-0 flex flex-col border-r border-[var(--portal-hairline)] bg-[var(--portal-surface)] transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } ${sidebarCollapsed ? 'lg:hidden' : 'lg:translate-x-0'}`}
      >
        {/* Brand Header */}
        <div className="px-4 py-4 border-b border-[var(--portal-hairline)] flex items-center justify-between gap-2">
          <Link href={buildHref('/admin')} className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#EA580C]/15 border border-[#EA580C]/35 flex items-center justify-center text-[var(--portal-accent-text)] font-mono font-bold text-xs shrink-0">
              HX
            </div>
            <div className="min-w-0">
              <span className="font-display font-bold text-[15px] tracking-tight text-[var(--portal-label)] block truncate">
                HackX Admin
              </span>
              <span className="text-[11px] text-[var(--portal-label-2)] block truncate">
                Operations &amp; CMS
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarCollapsed(true)}
            aria-label="Hide sidebar"
            title="Hide sidebar"
            className="hidden lg:flex p-1.5 rounded-lg text-[var(--portal-label-2)] hover:text-[var(--portal-label)] hover:bg-white/[0.06] cursor-pointer"
          >
            <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Quick Search Trigger */}
        <div className="px-3 pt-3 pb-1">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--portal-hairline)] bg-[var(--portal-elevated)] hover:border-[var(--portal-hairline-strong)] text-[var(--portal-label-2)] hover:text-[var(--portal-label)] text-[13px] flex items-center justify-between gap-2 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Quick jump...</span>
            </span>
            <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/[0.06] text-[var(--portal-label-2)]">
              Ctrl K
            </kbd>
          </button>
        </div>

        {/* Grouped Navigation */}
        <nav
          className="flex-1 overflow-y-auto px-3 py-3 space-y-4"
          aria-label="Super Admin navigation"
        >
          {navGroups.map((group) => {
            const isOpen = Boolean(openGroups[group.id]);
            return (
              <div key={group.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={isOpen}
                  className="w-full px-2 py-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--portal-label-2)] hover:text-[var(--portal-label)] transition-colors cursor-pointer"
                >
                  <span>{group.label}</span>
                  {isOpen ? (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>

                {isOpen && (
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const baseHref = item.href.split('?')[0];
                      const isActive =
                        baseHref === '/admin'
                          ? pathname === '/admin'
                          : pathname.startsWith(baseHref);

                      return (
                        <Link
                          key={item.label}
                          href={buildHref(item.href)}
                          onClick={() => setMobileOpen(false)}
                          className={`flex items-center justify-between min-h-[38px] px-3 py-2 rounded-xl text-[13.5px] font-medium transition-colors ${
                            isActive
                              ? 'bg-[#EA580C]/14 text-[var(--portal-label)] border border-[#EA580C]/30'
                              : 'text-[var(--portal-label-2)] hover:text-[var(--portal-label)] hover:bg-white/[0.04] border border-transparent'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                isActive
                                  ? 'text-[var(--portal-accent-text)]'
                                  : 'text-[var(--portal-label-2)]'
                              }`}
                              aria-hidden="true"
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.badge ? (
                            <span className="portal-tabular font-mono px-1.5 py-0.5 rounded-full bg-red-500/20 border border-red-500/40 text-[var(--portal-danger)] font-semibold text-[11px]">
                              {item.badge}
                            </span>
                          ) : null}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Account Footer */}
        <div className="p-3 border-t border-[var(--portal-hairline)] bg-[var(--portal-elevated)]/60">
          <div className="flex items-center justify-between gap-2 px-2 py-1">
            <div className="min-w-0">
              <span className="text-[11px] text-[var(--portal-label-2)] block">Signed in as</span>
              <span className="text-[13px] font-semibold text-[var(--portal-label)] truncate block">
                {adminName}
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="min-h-[36px] min-w-[36px] rounded-xl border border-[var(--portal-hairline)] text-[var(--portal-label-2)] hover:text-[var(--portal-danger)] hover:border-red-500/35 hover:bg-red-500/10 flex items-center justify-center transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Translucent Topbar (Apple Liquid Glass functional chrome) */}
        <header className="sticky top-0 z-30 portal-glass border-b border-[var(--portal-hairline)] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                aria-label="Show sidebar"
                title="Show sidebar"
                className="hidden lg:flex min-h-[38px] min-w-[38px] rounded-xl border border-[var(--portal-hairline-strong)] bg-[var(--portal-elevated)] text-[var(--portal-label)] items-center justify-center cursor-pointer"
              >
                <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
              </button>
            )}

            <span className="text-xs font-medium text-[var(--portal-label-2)] hidden sm:inline">
              Edition
            </span>
            <SelectDropdown
              variant="admin"
              ariaLabel="Select active hackathon edition"
              className="min-w-[200px] sm:min-w-[240px]"
              value={selectedEventId}
              onChange={handleEventChange}
              placeholder="No Events Found"
              options={events.map((ev) => ({
                value: ev._id,
                label: `${ev.name} ${ev.isActive ? '(Live)' : ev.isArchived ? '(Archived)' : '(Draft)'}`,
              }))}
            />

            {selectedEvent && (
              <PortalStatusPill
                tone={
                  selectedEvent.isActive
                    ? 'success'
                    : selectedEvent.isArchived
                      ? 'neutral'
                      : 'warning'
                }
                icon={selectedEvent.isActive ? Radio : undefined}
              >
                {selectedEvent.isActive
                  ? 'Live'
                  : selectedEvent.isArchived
                    ? 'Archived'
                    : 'Draft'}
              </PortalStatusPill>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              target="_blank"
              className="min-h-[38px] px-3.5 rounded-xl border border-[var(--portal-hairline-strong)] bg-[var(--portal-elevated)] hover:bg-white/[0.08] text-[13px] font-medium text-[var(--portal-label)] inline-flex items-center gap-1.5 transition-colors"
            >
              <span>View Site</span>
              <ExternalLink className="w-3.5 h-3.5 text-[var(--portal-label-2)]" aria-hidden="true" />
            </Link>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8 overflow-y-auto">
          {children}
        </main>
      </div>

      <AdminCommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        items={commandItems}
      />
    </div>
  );
}

export default function AdminPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="portal-shell min-h-screen flex items-center justify-center text-sm text-[var(--portal-label-2)]">
          Loading admin workspace...
        </div>
      }
    >
      <AdminPanelContent>{children}</AdminPanelContent>
    </Suspense>
  );
}
