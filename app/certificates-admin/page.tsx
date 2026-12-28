'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Award, ExternalLink, LayoutDashboard, Loader2, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import CertificateConsole from '@/components/shared/CertificateConsole';
import SelectDropdown from '@/components/shared/SelectDropdown';

interface EventSummary {
  _id: string;
  name: string;
  slug: string;
  isActive: boolean;
  isArchived: boolean;
}

function StandaloneCertificateAdminContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [events, setEvents] = useState<EventSummary[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [adminName, setAdminName] = useState('Admin');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let redirecting = false;
    fetch('/api/admin/context')
      .then((res) => {
        if (res.status === 401 || res.status === 403) {
          redirecting = true;
          router.replace('/admin/login');
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (!active || !data) return;
        const list: EventSummary[] = data.events || [];
        setEvents(list);
        if (data.admin?.name) setAdminName(data.admin.name);

        const paramId = searchParams.get('event');
        const matched = paramId ? list.find((e) => e._id === paramId) : null;
        const activeEv = list.find((e) => e.isActive) || list[0];
        setSelectedEventId((matched || activeEv)?._id || '');
      })
      .catch(() => {
        toast.error('Failed to load admin context');
      })
      .finally(() => {
        if (active && !redirecting) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router, searchParams]);

  const handleEventChange = (id: string) => {
    setSelectedEventId(id);
    const params = new URLSearchParams(searchParams.toString());
    params.set('event', id);
    router.push(`/certificates-admin?${params.toString()}`);
  };

  const handleLogout = async () => {
    await fetch('/api/admin/auth/logout', { method: 'POST' });
    toast.success('Signed out');
    router.push('/admin/login');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-navy text-offwhite flex items-center justify-center gap-2 font-mono text-xs text-muted">
        <Loader2 className="w-4 h-4 animate-spin text-signal" />
        Loading Certificate Studio...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-navy text-offwhite font-inter flex flex-col">
      <header className="sticky top-0 z-30 border-b border-rule bg-[#12141C]">
        <div className="mx-auto max-w-7xl px-4 sm:px-8 h-16 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-signal/15 border border-signal/40 flex items-center justify-center text-signal">
              <Award className="w-4 h-4" />
            </div>
            <div>
              <div className="font-mono text-xs font-bold tracking-tight text-offwhite">
                HACKX <span className="text-signal">CERTIFICATE STUDIO</span>
              </div>
              <div className="font-mono text-[10px] text-muted uppercase">
                Signed in as {adminName}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <SelectDropdown
              variant="admin"
              ariaLabel="Select hackathon edition"
              className="min-w-[220px] font-mono"
              value={selectedEventId}
              onChange={handleEventChange}
              placeholder="No Events Found"
              options={events.map((ev) => ({
                value: ev._id,
                label: `${ev.name} ${ev.isActive ? '(LIVE)' : ev.isArchived ? '(ARCHIVED)' : '(DRAFT)'}`,
              }))}
            />

            <Link
              href="/certificate"
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-rule bg-[#0A0B0F] font-mono text-xs text-offwhite hover:border-signal"
            >
              <span>Public Portal</span>
              <ExternalLink className="w-3 h-3 text-signal" />
            </Link>

            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-rule bg-[#0A0B0F] font-mono text-xs text-muted hover:text-offwhite hover:border-signal"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Main Admin</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign Out"
              className="p-2 border border-rule bg-[#0A0B0F] text-muted hover:text-red-400 hover:border-red-500/40"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 sm:px-8 py-8 flex-1">
        <CertificateConsole role="admin" eventIdParam={selectedEventId} />
      </main>
    </div>
  );
}

export default function StandaloneCertificateAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-navy flex items-center justify-center font-mono text-xs text-muted">
          Loading Certificate Studio...
        </div>
      }
    >
      <StandaloneCertificateAdminContent />
    </Suspense>
  );
}
