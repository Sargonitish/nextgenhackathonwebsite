'use client';

import { usePathname } from 'next/navigation';
import SwissFooter from '@/components/public/home/SwissFooter';

interface BuiltByData {
  name?: string;
  role?: string;
  portfolioUrl?: string;
  githubUrl?: string;
  linkedinUrl?: string;
  show?: boolean;
}

interface SocialsData {
  instagram?: string;
  linkedin?: string;
  twitter?: string;
  website?: string;
  whatsapp?: string;
}

interface GlobalSiteFooterProps {
  eventName: string;
  venueName?: string;
  venueAddress?: string;
  contactEmail?: string;
  socials?: SocialsData;
  builtBy?: BuiltByData;
}

const EXCLUDED_PREFIXES = [
  '/admin',
  '/organizer',
  '/checkin',
  '/certificates-admin',
  '/judging-admin',
  '/live',
  '/judge',
];

function isExcludedPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return EXCLUDED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export default function GlobalSiteFooter(props: GlobalSiteFooterProps) {
  const pathname = usePathname();
  if (isExcludedPath(pathname)) {
    return null;
  }

  return <SwissFooter {...props} />;
}
