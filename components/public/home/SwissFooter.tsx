import DoodleCrewFooter, {
  type CrewMember,
  type FooterAction,
  type FooterColumn,
  type FooterLink,
} from '@/components/ui/doodle-crew-footer';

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

const REPO_URL = 'https://github.com/Sargonitish/nextgenhackathonwebsite';
const ANDROID_APK_URL =
  process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() || `${REPO_URL}/releases/latest`;

function normalizeUrl(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function buildWordmark(eventName: string): string {
  const clean = eventName.trim().toUpperCase();
  if (!clean) return 'HACKX 26';
  const match = clean.match(/^([A-Z0-9]+)\s+20(\d{2})$/);
  if (match && `${match[1]} ${match[2]}`.length <= 10) {
    return `${match[1]} ${match[2]}`;
  }
  if (clean.length <= 9) return clean;
  return clean.split(/\s+/)[0].slice(0, 9) || 'HACKX 26';
}

function buildCrew(wordmark: string): CrewMember[] {
  const len = Math.max(1, wordmark.length);
  const idx = (ratio: number) => Math.min(len - 1, Math.max(0, Math.round(ratio * (len - 1))));
  return [
    { kind: 'yeti', letter: idx(0), seat: 'front', offset: -0.32, name: 'Bruno', says: 'Got snacks for the 2 AM push?' },
    { kind: 'bird', letter: idx(0.18), seat: 'top', offset: 0.02, name: 'Pip', says: 'Commit early, commit often!' },
    { kind: 'mushroom', letter: idx(0.32), seat: 'front', offset: 0.12, scale: 0.95, name: 'Morel', says: 'Works on my machine.' },
    { kind: 'kid', letter: idx(0.56), seat: 'top', offset: -0.05, name: 'Juno', says: 'Best view of the demo stage!' },
    { kind: 'ghost', letter: idx(0.82), seat: 'behind', offset: 0, name: 'Boo', says: 'Boo! Did you test edge cases?' },
    { kind: 'cat', letter: idx(1), seat: 'front', offset: 0.42, flip: true, name: 'Patch', says: 'Shipped before sunrise.' },
  ];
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
  const creditRole = builtBy?.role?.trim() || 'Built by';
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

  const blurbParts = [cleanVenueName, cleanVenueAddress].filter(Boolean);
  const blurb =
    blurbParts.length > 0
      ? blurbParts.join(', ')
      : '24 hours of code, mentorship, and midnight building on campus.';

  const connectLinks: FooterLink[] = [
    ...(cleanEmail ? [{ label: cleanEmail, href: `mailto:${cleanEmail}` }] : []),
    ...[
      { label: 'Instagram', href: normalizeUrl(socials?.instagram) },
      { label: 'LinkedIn', href: normalizeUrl(socials?.linkedin) },
      { label: 'Twitter / X', href: normalizeUrl(socials?.twitter) },
      { label: 'WhatsApp', href: normalizeUrl(socials?.whatsapp) },
      { label: 'Website', href: normalizeUrl(socials?.website) },
    ].filter((item) => Boolean(item.href)),
    { label: 'Open-Source Repo', href: REPO_URL },
  ];

  const columns: FooterColumn[] = [
    {
      title: 'Event',
      links: [
        { label: 'Prizes', href: '/#prizes' },
        { label: 'Tracks', href: '/#tracks' },
        { label: 'Schedule', href: '/#schedule' },
        { label: 'Rules', href: '/#rules' },
      ],
    },
    {
      title: 'Explore',
      links: [
        { label: 'Venue', href: '/#venue' },
        { label: 'FAQ', href: '/#faq' },
        { label: 'Projects', href: '/projects' },
        { label: 'Certificates', href: '/certificate' },
        { label: 'Results', href: '/results' },
        { label: 'Reviews', href: '/review' },
      ],
    },
    {
      title: 'Portals',
      links: [
        { label: 'Team Registration', href: '/register' },
        { label: 'Find Teammates', href: '/find-team' },
        { label: 'Participant Hub', href: '/me' },
        { label: 'Live Stage', href: '/live' },
        { label: 'Organizer Demo', href: '/demo' },
        { label: 'Download Android App', href: ANDROID_APK_URL },
      ],
    },
    {
      title: 'Connect',
      links: connectLinks,
    },
  ];

  const actions: FooterAction[] = [
    { label: 'Live Stage Timer', href: '/live', icon: 'flame', variant: 'outline' },
    { label: 'Register Your Team', href: '/register', icon: 'bolt', variant: 'solid' },
  ];

  const creditLinks: FooterLink[] = showCredit
    ? [
        ...(portfolioUrl ? [{ label: `${creditRole} ${creditName}`, href: portfolioUrl }] : []),
        ...(githubUrl ? [{ label: 'GitHub', href: githubUrl }] : []),
        ...(linkedinUrl ? [{ label: 'LinkedIn', href: linkedinUrl }] : []),
      ]
    : [];

  const wordmark = buildWordmark(eventName);

  return (
    <div className="relative z-20 -mt-px border-t border-rule w-full print:hidden">
      <DoodleCrewFooter
        wordmark={wordmark}
        brand={eventName}
        blurb={blurb}
        tagline="Built for builders who ship before sunrise."
        columns={columns}
        actions={actions}
        copyright={`© 2026 ${eventName}`}
        legal={[
          { label: 'Open-Source Repo', href: REPO_URL },
          { label: 'Organizer Portal', href: '/organizer/login' },
        ]}
        socials={creditLinks}
        crew={buildCrew(wordmark)}
        preset="night"
        palette={{
          background: '#0A0B0F',
          ink: '#F5F5F7',
          accent: '#EA580C',
        }}
        height="680px"
      />
    </div>
  );
}
