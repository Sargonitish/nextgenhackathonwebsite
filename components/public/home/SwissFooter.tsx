import Link from 'next/link';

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

function normalizeUrl(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export default function SwissFooter({
  eventName,
  venueName,
  venueAddress,
  contactEmail,
  socials,
  builtBy,
}: {
  eventName: string;
  venueName?: string;
  venueAddress?: string;
  contactEmail?: string;
  socials?: SocialsData;
  builtBy?: BuiltByData;
}) {
  const cleanVenueName = venueName?.trim() || '';
  const cleanVenueAddress = venueAddress?.trim() || '';
  const cleanEmail = contactEmail?.trim() || '';

  const showCredit = builtBy?.show !== false && Boolean(builtBy?.name || 'NITISH S');
  const creditName = builtBy?.name?.trim() || 'NITISH S';
  const creditRole = builtBy?.role?.trim() || 'Designed & built by';
  const portfolioUrl = normalizeUrl(
    builtBy?.portfolioUrl !== undefined ? builtBy.portfolioUrl : 'http://nitishportfolio.xo.je/'
  );
  const githubUrl = normalizeUrl(
    builtBy?.githubUrl !== undefined ? builtBy.githubUrl : 'https://github.com/Sargonitish'
  );
  const linkedinUrl = normalizeUrl(
    builtBy?.linkedinUrl !== undefined
      ? builtBy.linkedinUrl
      : 'https://www.linkedin.com/in/nitish-ping-perfect'
  );

  const socialItems = [
    { label: 'Instagram', href: normalizeUrl(socials?.instagram) },
    { label: 'LinkedIn', href: normalizeUrl(socials?.linkedin) },
    { label: 'Twitter / X', href: normalizeUrl(socials?.twitter) },
    { label: 'WhatsApp', href: normalizeUrl(socials?.whatsapp) },
    { label: 'Website', href: normalizeUrl(socials?.website) },
  ].filter((item) => Boolean(item.href));

  const hasConnectColumn = Boolean(cleanEmail) || socialItems.length > 0;

  return (
    <footer className="relative z-20 -mt-px bg-paper text-muted border-t border-rule">
      <div className="mx-auto max-w-7xl px-4 sm:px-8 py-12 space-y-10">
        {/* Top Brand & Action Row */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-md">
            <div className="font-grotesk text-xl font-bold tracking-tight text-ink">
              {eventName}
            </div>
            {cleanVenueName && (
              <p className="text-sm text-ink/80 font-medium">{cleanVenueName}</p>
            )}
            {cleanVenueAddress && (
              <p className="text-xs text-muted leading-relaxed">{cleanVenueAddress}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/register"
              className="min-h-[44px] px-5 py-2.5 bg-ink text-paper text-xs font-semibold uppercase tracking-wider inline-flex items-center justify-center hover:bg-signal hover:text-paper transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
            >
              Register Team
            </Link>
            <Link
              href="/find-registration"
              className="min-h-[44px] px-5 py-2.5 border border-rule bg-paper text-ink text-xs font-semibold uppercase tracking-wider inline-flex items-center justify-center hover:border-ink transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
            >
              Find My Ticket
            </Link>
          </div>
        </div>

        {/* Structured Multi-Column Navigation */}
        <div
          className={`border-t border-rule pt-8 grid grid-cols-1 ${
            hasConnectColumn ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
          } gap-8 text-sm`}
        >
          {/* Column 1: Event Sections */}
          <div className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-ink">
              Event Sections
            </div>
            <nav aria-label="Footer event sections" className="grid grid-cols-2 gap-x-4 gap-y-1">
              <a
                href="/#prizes"
                className="min-h-[40px] inline-flex items-center text-muted hover:text-ink transition-colors"
              >
                Prizes
              </a>
              <a
                href="/#tracks"
                className="min-h-[40px] inline-flex items-center text-muted hover:text-ink transition-colors"
              >
                Tracks
              </a>
              <a
                href="/#schedule"
                className="min-h-[40px] inline-flex items-center text-muted hover:text-ink transition-colors"
              >
                Schedule
              </a>
              <a
                href="/#rules"
                className="min-h-[40px] inline-flex items-center text-muted hover:text-ink transition-colors"
              >
                Rules
              </a>
              <a
                href="/#venue"
                className="min-h-[40px] inline-flex items-center text-muted hover:text-ink transition-colors"
              >
                Venue
              </a>
              <Link
                href="/certificate"
                className="min-h-[40px] inline-flex items-center text-muted hover:text-ink transition-colors"
              >
                Certificates
              </Link>
              <a
                href="/#faq"
                className="min-h-[40px] inline-flex items-center text-muted hover:text-ink transition-colors"
              >
                FAQ
              </a>
            </nav>
          </div>

          {/* Column 2: Participant & Crew Tools */}
          <div className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-ink">
              Portal &amp; Tools
            </div>
            <nav aria-label="Footer portal tools" className="flex flex-col items-start gap-1">
              <Link
                href="/register"
                className="min-h-[40px] inline-flex items-center text-muted hover:text-ink transition-colors"
              >
                Team Registration
              </Link>
              <Link
                href="/find-registration"
                className="min-h-[40px] inline-flex items-center text-muted hover:text-ink transition-colors"
              >
                Find Registration Pass
              </Link>
              <Link
                href="/live"
                className="min-h-[40px] inline-flex items-center text-muted hover:text-ink transition-colors"
              >
                Live Status
              </Link>
              <Link
                href="/organizer/login"
                className="min-h-[40px] inline-flex items-center text-muted hover:text-ink transition-colors"
              >
                Organizer Portal
              </Link>
            </nav>
          </div>

          {/* Column 3: Connect & Contact (only rendered when non-empty) */}
          {hasConnectColumn && (
            <div className="space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-ink">
                Connect
              </div>
              <div className="flex flex-col items-start gap-1">
                {cleanEmail && (
                  <a
                    href={`mailto:${cleanEmail}`}
                    className="min-h-[40px] inline-flex items-center text-ink underline decoration-rule underline-offset-4 hover:decoration-signal hover:text-signal transition-colors break-all"
                  >
                    {cleanEmail}
                  </a>
                )}
                {socialItems.map((item) => (
                  <a
                    key={item.label}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] inline-flex items-center text-muted hover:text-ink transition-colors"
                  >
                    {item.label}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Utility & Developer Credit Bar */}
        <div className="border-t border-rule pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted">
            <span>&copy; 2026 {eventName}</span>
            <a
              href="https://github.com/Sargonitish/nextgenhackathonwebsite"
              target="_blank"
              rel="noopener noreferrer"
              className="text-ink underline decoration-rule underline-offset-4 hover:decoration-signal hover:text-signal transition-colors"
            >
              Open-Source Repo
            </a>
            <Link
              href="/demo"
              className="hover:text-signal transition-colors"
            >
              Organizer Demo
            </Link>
          </div>

          {showCredit && (
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                {creditRole}{' '}
                {portfolioUrl ? (
                  <a
                    href={portfolioUrl}
                    target="_blank"
                    rel="noopener"
                    className="text-ink underline decoration-signal underline-offset-4 hover:text-signal transition-colors"
                  >
                    {creditName}
                  </a>
                ) : (
                  <span className="text-ink">{creditName}</span>
                )}
              </span>
              {githubUrl && (
                <a
                  href={githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-signal transition-colors"
                >
                  GitHub
                </a>
              )}
              {linkedinUrl && (
                <a
                  href={linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-signal transition-colors"
                >
                  LinkedIn
                </a>
              )}
            </p>
          )}
        </div>
      </div>
    </footer>
  );
}
