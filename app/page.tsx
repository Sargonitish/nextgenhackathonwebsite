import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { getActiveEvent } from '@/lib/activeEvent';
import { and, eq } from 'drizzle-orm';
import { db, organizers as organizersTable } from '@/db';
import { withIds } from '@/lib/dbHelpers';
import SwissHeader from '@/components/public/home/SwissHeader';
import SwissHero from '@/components/public/home/SwissHero';
import {
  SwissPrizesSection,
  SwissTracksSection,
} from '@/components/public/home/SwissPrizesTracks';
import SwissSchedule from '@/components/public/home/SwissSchedule';
import {
  SwissRulesSection,
  SwissFaqSection,
} from '@/components/public/home/SwissRulesFaq';
import {
  SwissCoordinatorsSection,
  SwissVenueSection,
  type OrganizerItem,
} from '@/components/public/home/SwissContactVenue';
import { SwissSponsorsGallery } from '@/components/public/home/SwissSponsorsGallery';
import SwissFooter from '@/components/public/home/SwissFooter';
import ParticleCloak from '@/components/public/home/ParticleCloak';
import { formatFeeLabel } from '@/lib/payment';

export const revalidate = 60;

async function getPublicOrganizers(): Promise<OrganizerItem[]> {
  const orgDocs = await db
    .select({
      id: organizersTable.id,
      name: organizersTable.name,
      type: organizersTable.type,
      duty: organizersTable.duty,
      photoUrl: organizersTable.photoUrl,
      phone: organizersTable.phone,
      email: organizersTable.email,
      department: organizersTable.department,
      college: organizersTable.college,
      yearOrDesignation: organizersTable.yearOrDesignation,
    })
    .from(organizersTable)
    .where(and(eq(organizersTable.status, 'approved'), eq(organizersTable.showOnWebsite, true)));
  return withIds(orgDocs) as unknown as OrganizerItem[];
}

export default async function HomePage() {
  let event = null;
  let organizers: OrganizerItem[] = [];

  try {
    const [activeEvent, publicOrgs] = await Promise.all([
      getActiveEvent({ bypassCache: true }),
      getPublicOrganizers(),
    ]);
    event = activeEvent;
    organizers = publicOrgs;
  } catch (err) {
    console.error('Error fetching active event or organizers:', err);
  }

  // Standby Coming Soon page when no active event exists
  if (!event) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center p-6 text-left bg-paper text-ink font-inter">
        <div className="max-w-md border border-ink p-8 bg-paper-2 shadow-hard-ink">
          <div className="font-mono text-xs text-signal font-bold uppercase tracking-widest mb-3">
            SYSTEM STATUS / STANDBY
          </div>
          <h1 className="font-grotesk text-2xl font-bold tracking-tight text-ink mb-3">
            HACKX 2026 COMING SOON
          </h1>
          <p className="mb-6 text-sm text-muted leading-relaxed">
            No active hackathon edition is currently published in the database.
            Initialize event configuration or access the management console below.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 text-xs">
            <Link
              href="/admin/setup"
              className="px-5 py-3 bg-signal text-signal-ink font-medium text-center border border-ink"
            >
              Admin Setup
            </Link>
            <Link
              href="/admin/login"
              className="px-5 py-3 border border-ink text-ink text-center hover:bg-black/5 transition-colors"
            >
              Admin Login
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const plainEvent = JSON.parse(JSON.stringify(event));
  const sections = plainEvent.branding?.sections || {};
  const displayName = plainEvent.name || 'HackX 2026';
  const displayTagline = plainEvent.content?.heroTagline;
  const minTeamSize = plainEvent.settings?.minTeamSize || 2;
  const maxTeamSize = plainEvent.settings?.maxTeamSize || 4;
  const maxTeams = plainEvent.settings?.maxTeams || 150;
  const registrationOpen = plainEvent.settings?.registrationOpen ?? true;
  const durationLabel = plainEvent.content?.durationLabel || '24 Hours';
  const payment = plainEvent.settings?.payment;
  const isPaid = Boolean(payment?.isPaid && payment?.amount && payment.amount > 0);
  const feeLabel = formatFeeLabel(payment);
  const scheduleTitle = plainEvent.content?.scheduleTitle || '24-Hour Schedule';
  const scheduleSubtitle =
    plainEvent.content?.scheduleSubtitle ||
    'From check-in breakfast and architecture mentorship to midnight pizza and live jury demos.';

  return (
    <div className="studio-theme min-h-screen bg-paper text-ink font-inter flex flex-col relative selection:bg-signal selection:text-signal-ink">
      <ParticleCloak dotColor="245, 245, 247" dotOpacity={0.24} staticOpacity={0.16} />
      <div aria-hidden="true" className="studio-scroll-progress" />

      <div className="relative z-10 flex flex-col flex-1">
      <SwissHeader
        eventName={displayName}
        logoUrl={plainEvent.branding?.logoUrl}
        registrationOpen={registrationOpen}
        timer={plainEvent.timer}
        sections={sections}
        durationLabel={durationLabel}
        initialServerNow={Date.now()}
      />

      <main className="flex-1">
        {sections.hero !== false && (
          <SwissHero
            title={displayName}
            tagline={displayTagline}
            venueName={plainEvent.content?.venueName}
            scheduledStart={plainEvent.timer?.scheduledStart}
            timer={plainEvent.timer}
            minTeamSize={minTeamSize}
            maxTeamSize={maxTeamSize}
            prizePool={plainEvent.content?.prizePool}
            registrationOpen={registrationOpen}
            durationLabel={durationLabel}
            payment={payment}
          />
        )}

        {(sections.about !== false || sections.prizes !== false) && (
          <SwissPrizesSection
            aboutTitle={plainEvent.content?.aboutTitle}
            aboutText={plainEvent.content?.aboutText}
            prizePool={plainEvent.content?.prizePool}
            durationLabel={durationLabel}
            prizes={sections.prizes !== false ? plainEvent.prizes || [] : []}
          />
        )}

        {sections.tracks !== false && (
          <SwissTracksSection tracks={plainEvent.tracks || []} />
        )}

        {sections.schedule !== false && (
          <SwissSchedule
            schedule={plainEvent.schedule || []}
            title={scheduleTitle}
            subtitle={scheduleSubtitle}
          />
        )}

        {sections.rules !== false && (
          <SwissRulesSection
            rulesText={plainEvent.content?.rulesText || ''}
            minTeamSize={minTeamSize}
            maxTeamSize={maxTeamSize}
            payment={payment}
          />
        )}

        <SwissCoordinatorsSection
          coordinators={plainEvent.coordinators || []}
          organizers={organizers}
          showCoordinators={sections.coordinators !== false}
          showOrganizers={sections.organizers !== false}
        />

        <SwissSponsorsGallery
          sponsors={plainEvent.sponsors || []}
          gallery={plainEvent.gallery || []}
          showSponsors={sections.sponsors !== false}
          showGallery={sections.gallery !== false}
        />

        {/* Final CTA */}
        <section className="bg-paper-2 border-b border-rule">
          <div className="mx-auto max-w-7xl px-4 sm:px-8 py-14 sm:py-20 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="max-w-2xl">
              <h2 className="font-grotesk text-3xl sm:text-5xl font-bold tracking-tight text-ink mb-3">
                Ready to Ship in {durationLabel}?
              </h2>
              <p className="text-base sm:text-lg text-muted">
                Lock your spot before the {maxTeams}-team cap fills.{' '}
                {isPaid ? `Entry fee ${feeLabel} via UPI.` : 'Free registration,'}{' '}
                instant QR check-in ticket{isPaid ? ' after verification' : ''}.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Link
                href={registrationOpen ? '/register' : '/find-registration'}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-8 bg-signal text-signal-ink text-sm font-medium shadow-hard-ink motion-safe:hover:translate-x-[2px] motion-safe:hover:translate-y-[2px] transition-transform motion-reduce:transition-none"
              >
                <span>{registrationOpen ? 'Register Your Team' : 'Find My Ticket'}</span>
                <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                href="/find-registration"
                className="inline-flex items-center justify-center min-h-[48px] px-6 border border-ink text-sm font-medium text-ink hover:bg-white/5 transition-colors"
              >
                Find My Ticket
              </Link>
            </div>
          </div>
        </section>

        {/* Venue & Google Maps (Placed after Ready to Ship CTA) */}
        {sections.venue !== false && (
          <SwissVenueSection
            venueName={plainEvent.content?.venueName}
            venueAddress={plainEvent.content?.venueAddress}
            mapEmbedUrl={plainEvent.content?.mapEmbedUrl}
            contactEmail={plainEvent.content?.contactEmail}
            contactPhone={plainEvent.content?.contactPhone}
          />
        )}

        {sections.faq !== false && (
          <SwissFaqSection
            faqs={plainEvent.faqs || []}
            durationLabel={durationLabel}
          />
        )}
      </main>

      {sections.contact !== false && (
        <SwissFooter
          eventName={displayName}
          venueName={plainEvent.content?.venueName}
          venueAddress={plainEvent.content?.venueAddress}
          contactEmail={plainEvent.content?.contactEmail}
          socials={plainEvent.content?.socials}
          builtBy={plainEvent.content?.builtBy}
        />
      )}
      </div>
    </div>
  );
}
