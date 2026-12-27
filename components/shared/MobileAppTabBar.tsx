'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Award, Home, QrCode, Timer } from 'lucide-react';

const HIDDEN_PREFIXES = [
  '/live',
  '/register',
  '/admin',
  '/organizer',
  '/checkin',
  '/certificates-admin',
  '/judging-admin',
  '/offline',
  '/judge',
];

function shouldHideTabBar(pathname: string | null): boolean {
  if (!pathname) return true;
  return HIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

const TABS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/me', label: 'My Pass', icon: QrCode },
  { href: '/live', label: 'Live', icon: Timer },
  { href: '/certificate', label: 'Certs', icon: Award },
];

export default function MobileAppTabBar() {
  const pathname = usePathname();
  if (shouldHideTabBar(pathname)) {
    return null;
  }

  return (
    <>
      {/* Spacer so bottom content is never obscured on mobile */}
      <div className="h-16 md:hidden print:hidden" aria-hidden="true" />

      <nav
        aria-label="Mobile app navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-rule bg-[#0A0B0F]/95 backdrop-blur-md print:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="grid grid-cols-4 h-16">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active =
              tab.href === '/'
                ? pathname === '/'
                : pathname === tab.href || pathname?.startsWith(`${tab.href}/`);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`flex flex-col items-center justify-center gap-1 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                  active ? 'text-signal font-bold' : 'text-offwhite/65 hover:text-offwhite'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
