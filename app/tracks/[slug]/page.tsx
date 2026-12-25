import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { db, teams } from '@/db';
import {
  Bot,
  Shield,
  Activity,
  Cpu,
  Globe,
  Code,
  Database,
  Smartphone,
  ArrowLeft,
  ArrowRight,
  Trophy,
  Layers,
  CheckSquare,
  Wrench,
  FileText,
  Users,
} from 'lucide-react';
import { getActiveEvent } from '@/lib/activeEvent';
import { formatIstDateOnly } from '@/lib/eventStatus';
import {
  DEFAULT_TRACKS,
  TrackItem,
  findTrackBySlug,
  parseTrackLines,
  slugifyTrackTitle,
} from '@/lib/tracks';
import BlueprintBackground from '@/components/public/BlueprintBackground';
import CustomCursor from '@/components/public/CustomCursor';
import Navbar from '@/components/public/Navbar';
import Footer from '@/components/public/Footer';

export const dynamic = 'force-dynamic';

function TrackIcon({ name, className }: { name?: string; className?: string }) {
  switch (name) {
    case 'Bot':
      return <Bot className={className} />;
    case 'Shield':
      return <Shield className={className} />;
    case 'Activity':
      return <Activity className={className} />;
    case 'Cpu':
      return <Cpu className={className} />;
    case 'Globe':
      return <Globe className={className} />;
    case 'Database':
      return <Database className={className} />;
    case 'Smartphone':
      return <Smartphone className={className} />;
    case 'Code':
    default:
      return <Code className={className} />;
  }
}

async function resolveTrackData(slug: string) {
  let plainEvent: any = null;
  let trackCounts: Record<string, number> = {};
  let totalRegistered = 0;
  try {
    const event = await getActiveEvent({ bypassCache: true });
    if (event) {
      plainEvent = JSON.parse(JSON.stringify(event));
      const rows = await db
        .select({ track: teams.track })
        .from(teams)
        .where(eq(teams.eventId, event.id));
      totalRegistered = rows.length;
      for (const row of rows) {
        const key = (row.track || '').trim().toLowerCase();
        if (key) {
          trackCounts[key] = (trackCounts[key] ?? 0) + 1;
        }
      }
    }
  } catch (err) {
    console.error('Error loading active event for track page:', err);
  }

  const allTracks: TrackItem[] =
    plainEvent?.tracks && plainEvent.tracks.length > 0 ? plainEvent.tracks : DEFAULT_TRACKS;

  const matched = findTrackBySlug(allTracks, slug);
  return { plainEvent, allTracks, matched, trackCounts, totalRegistered };
}

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const { plainEvent, matched } = await resolveTrackData(params.slug);
  if (!matched) {
    return {
      title: 'Track Not Found',
    };
  }

  const eventName = plainEvent?.content?.heroTitle || plainEvent?.name || 'HackX 2026';
  const title = `${matched.track.title} | ${eventName}`;
  const description = (matched.track.detailedDescription || matched.track.description).slice(0, 155);

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'article',
    },
  };
}

export default async function TrackDetailPage({
  params,
}: {
  params: { slug: string };
}) {
  const { plainEvent, allTracks, matched, trackCounts, totalRegistered } =
    await resolveTrackData(params.slug);

  if (!matched) {
    notFound();
  }

  const { track, index } = matched;
  const trackNum = String(index + 1).padStart(2, '0');
  const displayTitle = plainEvent?.content?.heroTitle || plainEvent?.name || 'HACKX 2026';
  const sections = plainEvent?.branding?.sections || {};
  const navSections = {
    ...sections,
    sponsors: sections.sponsors !== false && (plainEvent?.sponsors?.length ?? 0) > 0,
    gallery: sections.gallery !== false && (plainEvent?.gallery?.length ?? 0) > 0,
  };
  const registrationOpen = plainEvent?.settings?.registrationOpen ?? true;
  const deadlinePassed = Boolean(
    plainEvent?.settings?.registrationDeadline &&
      new Date() > new Date(plainEvent.settings.registrationDeadline)
  );

  const trackKey = track.title.trim().toLowerCase();
  const trackRegistered = trackCounts[trackKey] ?? 0;
  const rawTrackMax = (track as TrackItem & { maxTeams?: number | null }).maxTeams;
  const trackMaxTeams =
    typeof rawTrackMax === 'number' && rawTrackMax > 0 ? rawTrackMax : null;
  const trackRemaining =
    trackMaxTeams !== null ? Math.max(0, trackMaxTeams - trackRegistered) : null;
  const isTrackFull = trackMaxTeams !== null && trackRegistered >= trackMaxTeams;

  const rawEventMax = plainEvent?.settings?.maxTeams;
  const eventMaxTeams =
    typeof rawEventMax === 'number' && rawEventMax > 0 ? Number(rawEventMax) : null;
  const eventRemaining =
    eventMaxTeams !== null ? Math.max(0, eventMaxTeams - totalRegistered) : null;
  const isEventFull = eventRemaining === 0;
  const canRegisterForTrack =
    registrationOpen && !deadlinePassed && !isTrackFull && !isEventFull;

  const problemList = parseTrackLines(track.problemStatements);
  const deliverableList = parseTrackLines(track.deliverables);
  const criteriaList = parseTrackLines(track.judgingCriteria);
  const releaseDateLabel = formatIstDateOnly(plainEvent?.timer?.scheduledStart);
  const otherTracks = allTracks
    .map((t, i) => ({ track: t, num: String(i + 1).padStart(2, '0') }))
    .filter((_, i) => i !== index);

  return (
    <div className="min-h-dvh bg-navy text-offwhite relative flex flex-col selection:bg-yellow selection:text-navy">
      <CustomCursor />
      <BlueprintBackground />

      <Navbar
        eventName={displayTitle}
        logoUrl={plainEvent?.branding?.logoUrl}
        sections={navSections}
        registrationOpen={registrationOpen}
      />

      <main className="flex-1 relative z-10 max-w-[1100px] w-full mx-auto px-4 sm:px-8 py-10 sm:py-16">
        {/* Top Back Navigation & Track Code */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-line font-mono text-xs">
          <Link
            href="/#tracks"
            className="inline-flex items-center gap-2 text-offwhite/75 hover:text-yellow transition-colors uppercase tracking-wider font-bold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Innovation Tracks</span>
          </Link>

          <div className="inline-flex items-center gap-2.5 px-3 py-1.5 border border-yellow/50 bg-[#0c223f] text-yellow font-bold uppercase tracking-widest text-[11px]">
            <span className="w-2 h-2 bg-yellow animate-pulse motion-reduce:animate-none" />
            <TrackIcon name={track.icon} className="w-3.5 h-3.5" />
            <span>Track Spec // {trackNum}</span>
          </div>
        </div>

        {/* Hero Header */}
        <header className="py-8 sm:py-10 border-b border-line">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-3xl">
              <div className="font-mono text-xs text-yellow uppercase tracking-widest mb-3">
                [ {displayTitle} / Track {trackNum} ]
              </div>
              <h1 className="font-display font-black text-3xl sm:text-5xl text-offwhite tracking-tight leading-[1.08]">
                {track.title}
              </h1>
              <p className="mt-4 font-mono text-sm sm:text-base text-offwhite/80 leading-relaxed">
                {track.description}
              </p>

              {track.prizeNote && track.prizeNote.trim().length > 0 && (
                <div className="mt-5 inline-flex items-center gap-2.5 px-4 py-2 border border-yellow bg-yellow/10 text-yellow font-mono text-xs sm:text-sm font-bold uppercase tracking-wider">
                  <Trophy className="w-4 h-4 shrink-0" />
                  <span>{track.prizeNote}</span>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2.5 font-mono text-xs">
                <span
                  className={`inline-flex items-center gap-2 px-3 py-1.5 border ${
                    isTrackFull || isEventFull
                      ? 'border-red-500/50 bg-red-500/10 text-red-300'
                      : 'border-line bg-[#0c223f] text-offwhite'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 text-yellow shrink-0" aria-hidden="true" />
                  {isTrackFull ? (
                    <span className="font-bold uppercase">
                      Track Full ({trackRegistered}/{trackMaxTeams} teams)
                    </span>
                  ) : trackMaxTeams !== null ? (
                    <span>
                      {trackRegistered}/{trackMaxTeams} teams registered ({trackRemaining}{' '}
                      {trackRemaining === 1 ? 'spot' : 'spots'} left)
                    </span>
                  ) : (
                    <span>
                      {trackRegistered} {trackRegistered === 1 ? 'team' : 'teams'} registered
                    </span>
                  )}
                </span>

                {eventRemaining !== null && (
                  <span
                    className={`inline-flex items-center px-3 py-1.5 border ${
                      isEventFull
                        ? 'border-red-500/50 bg-red-500/10 text-red-300'
                        : 'border-line bg-[#0c223f]/60 text-offwhite/80'
                    }`}
                  >
                    {isEventFull
                      ? 'Event capacity full'
                      : `${eventRemaining} event ${eventRemaining === 1 ? 'spot' : 'spots'} remaining`}
                  </span>
                )}
              </div>
            </div>

            {canRegisterForTrack ? (
              <div className="shrink-0">
                <Link
                  href={`/register?track=${encodeURIComponent(track.title)}`}
                  className="px-6 py-3.5 bg-yellow text-navy font-mono font-bold uppercase tracking-wider text-xs sm:text-sm inline-flex items-center gap-2.5 border border-yellow shadow-hard hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-hard-sm transition-all"
                >
                  <span>Register for This Track</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            ) : (
              <div className="shrink-0">
                <Link
                  href="/#tracks"
                  className="px-5 py-3 border border-line bg-[#0c223f] text-offwhite/80 hover:border-yellow hover:text-yellow font-mono font-bold uppercase tracking-wider text-xs inline-flex items-center gap-2"
                >
                  <span>{isTrackFull ? 'Track Full: Browse Other Tracks' : 'Registrations Closed'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )}
          </div>
        </header>

        {/* Detailed Sections */}
        <div className="py-8 sm:py-10 space-y-10 font-mono">
          {/* 01: Track Overview */}
          <section className="border border-line bg-[#0c223f]/65 p-6 sm:p-8 shadow-hard-sm">
            <div className="text-xs text-yellow uppercase tracking-widest font-bold mb-3 flex items-center gap-2">
              <FileText className="w-4 h-4" />
              <span>01 {'//'} Track Overview &amp; Scope</span>
            </div>
            <p className="text-sm sm:text-base text-offwhite/90 leading-relaxed whitespace-pre-line">
              {track.detailedDescription?.trim() || track.description}
            </p>
          </section>

          {/* 02: Problem Statements (or transparent release notice when unpublished) */}
          {problemList.length > 0 ? (
            <section>
              <div className="text-xs text-yellow uppercase tracking-widest font-bold mb-4 flex items-center gap-2">
                <Layers className="w-4 h-4" />
                <span>02 {'//'} Problem Statements &amp; Focus Areas</span>
              </div>
              <div className="border border-line divide-y divide-line bg-[#0c223f]/50">
                {problemList.map((item, i) => (
                  <div
                    key={i}
                    className="p-4 sm:p-5 flex items-start gap-4 text-xs sm:text-sm hover:bg-white/[0.02] transition-colors"
                  >
                    <span className="font-display font-black text-lg sm:text-xl text-yellow shrink-0 w-8">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <p className="text-offwhite/90 leading-relaxed pt-0.5">{item}</p>
                  </div>
                ))}
              </div>
            </section>
          ) : (
            <section className="border border-line bg-[#0c223f]/55 p-6 sm:p-8 space-y-3">
              <div className="text-xs text-yellow uppercase tracking-widest font-bold flex items-center gap-2">
                <Layers className="w-4 h-4" />
                <span>02 {'//'} Problem Statements &amp; Judging Rubric</span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-offwhite">
                Problem statements release on {releaseDateLabel}
              </h2>
              <p className="text-xs sm:text-sm text-offwhite/80 leading-relaxed max-w-2xl">
                Detailed challenge prompts and judging rubrics for {track.title} are unlocked at opening ceremony so every team starts on equal footing. Register your team now, prepare your development environment, and bring your laptops and college IDs.
              </p>
            </section>
          )}

          {/* 03: Deliverables & Judging Criteria */}
          {(deliverableList.length > 0 || criteriaList.length > 0) && (
            <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {deliverableList.length > 0 && (
                <div className="border border-line bg-[#0c223f]/55 p-6">
                  <div className="text-xs text-yellow uppercase tracking-widest font-bold mb-4 flex items-center gap-2">
                    <CheckSquare className="w-4 h-4" />
                    <span>03 {'//'} Expected Deliverables</span>
                  </div>
                  <ul className="space-y-3 text-xs sm:text-sm text-offwhite/85">
                    {deliverableList.map((item, i) => (
                      <li key={i} className="flex items-start gap-2.5 leading-relaxed">
                        <span className="text-yellow font-bold shrink-0" aria-hidden="true">
                          &gt;
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {criteriaList.length > 0 && (
                <div className="border border-line bg-[#0c223f]/55 p-6">
                  <div className="text-xs text-yellow uppercase tracking-widest font-bold mb-4">
                    04 {'//'} Judging &amp; Evaluation Criteria
                  </div>
                  <ul className="space-y-3 text-xs sm:text-sm text-offwhite/85">
                    {criteriaList.map((item, i) => (
                      <li key={i} className="flex items-start gap-2.5 leading-relaxed">
                        <span className="text-yellow font-bold shrink-0" aria-hidden="true">
                          &gt;
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* 05: Recommended Stack & Resources */}
          {track.resources && track.resources.trim().length > 0 && (
            <section className="border border-line bg-[#0c223f]/65 p-6">
              <div className="text-xs text-yellow uppercase tracking-widest font-bold mb-2.5 flex items-center gap-2">
                <Wrench className="w-4 h-4" />
                <span>Recommended Stack, APIs &amp; Resources</span>
              </div>
              <p className="text-xs sm:text-sm text-offwhite/85 leading-relaxed whitespace-pre-line">
                {track.resources}
              </p>
            </section>
          )}

          {/* Bottom Action Bar */}
          <section className="border-t border-b border-line py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <Link
              href="/#tracks"
              className="inline-flex items-center gap-2 text-xs text-offwhite/75 hover:text-yellow transition-colors uppercase tracking-wider font-bold"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to All Tracks</span>
            </Link>

            {canRegisterForTrack ? (
              <Link
                href={`/register?track=${encodeURIComponent(track.title)}`}
                className="px-6 py-3 bg-yellow text-navy font-bold uppercase tracking-wider text-xs inline-flex items-center gap-2 border border-yellow shadow-hard-sm hover:opacity-90 transition-opacity"
              >
                <span>Register Team in {track.title}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <span className="px-5 py-2.5 border border-line bg-[#0c223f] text-offwhite/70 font-bold uppercase tracking-wider text-xs">
                {isTrackFull
                  ? 'Track Capacity Full'
                  : isEventFull
                    ? 'Event Capacity Full'
                    : 'Registration Closed'}
              </span>
            )}
          </section>

          {/* Other Tracks Quick Switcher */}
          {otherTracks.length > 0 && (
            <section className="pt-2">
              <div className="text-xs text-offwhite/60 uppercase tracking-widest font-bold mb-4">
                {'//'} Explore Other Innovation Tracks
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {otherTracks.map(({ track: other, num }) => {
                  const otherCount = trackCounts[other.title.trim().toLowerCase()] ?? 0;
                  const otherMax = (other as TrackItem & { maxTeams?: number | null }).maxTeams;
                  const otherHasCap = typeof otherMax === 'number' && otherMax > 0;
                  const otherFull = otherHasCap && otherCount >= (otherMax as number);
                  return (
                    <Link
                      key={other._id || num}
                      href={`/tracks/${slugifyTrackTitle(other.title)}`}
                      className="group border border-line bg-[#0c223f]/40 hover:border-yellow p-4 flex items-center justify-between gap-4 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[10px] text-yellow font-bold uppercase tracking-widest">
                          <span>Track {num}</span>
                          {otherHasCap && (
                            <span className={otherFull ? 'text-red-400' : 'text-offwhite/65'}>
                              {otherFull
                                ? '(Full)'
                                : `(${Math.max(0, (otherMax as number) - otherCount)} left)`}
                            </span>
                          )}
                        </div>
                        <div className="font-display font-bold text-base text-offwhite group-hover:text-yellow transition-colors truncate mt-0.5">
                          {other.title}
                        </div>
                      </div>
                      <ArrowRight
                        aria-hidden="true"
                        className="w-4 h-4 text-offwhite/60 group-hover:text-yellow group-hover:translate-x-1 transition-all shrink-0"
                      />
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </main>

      {sections.contact !== false && (
        <Footer
          eventName={displayTitle}
          contactEmail={plainEvent?.content?.contactEmail}
          socials={plainEvent?.content?.socials}
          madeBy={plainEvent?.content?.madeBy || 'Made by students for builders worldwide'}
          builtBy={plainEvent?.content?.builtBy}
        />
      )}
    </div>
  );
}
