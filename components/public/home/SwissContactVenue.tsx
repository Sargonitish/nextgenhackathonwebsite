import Image from 'next/image';
import { ArrowUpRight, Mail, MapPin, Phone } from 'lucide-react';

export interface CoordinatorItem {
  _id?: string;
  name: string;
  role: string;
  type?: 'faculty' | 'student';
  phone?: string;
  email?: string;
  photoUrl?: string;
  linkedin?: string;
  department?: string;
  college?: string;
  order?: number;
}

export interface OrganizerItem {
  _id?: string;
  name: string;
  type?: 'faculty' | 'student' | 'external';
  duty?: string;
  photoUrl?: string | null;
  phone?: string;
  email?: string;
  department?: string;
  college?: string;
  yearOrDesignation?: string;
}

const DUTY_LABELS: Record<string, string> = {
  registration_desk: 'Registration Desk',
  tech_support: 'Tech & Lab Support',
  hospitality: 'Hospitality & Food',
  logistics: 'Logistics & Venue',
  other: 'Operations Lead',
};

function getInitials(rawName: string): string {
  const cleaned = rawName
    .replace(/\b(MR|MRS|MS|DR|PROF)\.?\s+/gi, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'HX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function normalizeUrl(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export function SwissCoordinatorsSection({
  coordinators,
  organizers,
  showCoordinators,
  showOrganizers,
}: {
  coordinators: CoordinatorItem[];
  organizers: OrganizerItem[];
  showCoordinators: boolean;
  showOrganizers: boolean;
}) {
  const sortedCoords = [...coordinators].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  if (!showCoordinators && !showOrganizers) return null;

  return (
    <section id="contact" className="border-b border-rule scroll-mt-28 md:scroll-mt-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-8 py-14 sm:py-20">
        <div id="coordinators" className="max-w-2xl mb-10 scroll-mt-28 md:scroll-mt-20">
          <h2 className="font-grotesk text-3xl sm:text-5xl font-bold tracking-tight text-ink mb-3">
            Coordinators and Organizers
          </h2>
          <p className="text-base sm:text-lg text-muted leading-relaxed">
            Reach out to our student leads or faculty organizers for team
            support, campus directions, and event-day assistance.
          </p>
        </div>

        {showCoordinators && sortedCoords.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {sortedCoords.map((coord, idx) => {
              const linkedinHref = normalizeUrl(coord.linkedin);
              const displayName = coord.name.trim();
              return (
                <div
                  key={coord._id || idx}
                  className="border border-ink bg-paper-2 p-6 flex flex-col sm:flex-row gap-5 items-start"
                >
                  <div className="w-24 h-24 sm:w-28 sm:h-28 border border-ink bg-paper overflow-hidden shrink-0 flex items-center justify-center">
                    {coord.photoUrl ? (
                      <Image
                        src={coord.photoUrl}
                        alt={displayName}
                        width={240}
                        height={240}
                        unoptimized
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="font-grotesk text-2xl font-bold text-ink">
                        {getInitials(displayName)}
                      </span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <h3 className="font-grotesk text-xl font-bold text-ink mb-1">
                      {displayName}
                    </h3>
                    <p className="text-sm font-medium text-signal mb-3">
                      {coord.role}
                    </p>

                    <div className="space-y-1.5 font-mono text-sm text-muted">
                      {coord.phone && (
                        <a
                          href={`tel:${coord.phone.replace(/\s+/g, '')}`}
                          className="flex items-center gap-2 hover:text-ink py-1"
                        >
                          <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{coord.phone}</span>
                        </a>
                      )}
                      {coord.email && (
                        <a
                          href={`mailto:${coord.email}`}
                          className="flex items-center gap-2 hover:text-ink py-1 break-all"
                        >
                          <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{coord.email}</span>
                        </a>
                      )}
                      {linkedinHref && (
                        <a
                          href={linkedinHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-ink underline decoration-signal underline-offset-4 hover:text-signal py-1"
                        >
                          <span>LinkedIn Profile</span>
                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {showOrganizers && organizers.length > 0 && (
          <div id="organizers" className="border-t border-rule pt-8 scroll-mt-28 md:scroll-mt-20">
            <h3 className="font-grotesk text-2xl sm:text-3xl font-bold text-ink mb-6">
              Organizing Committee
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {organizers.map((org, idx) => (
                <div
                  key={org._id || idx}
                  className="border border-rule bg-paper-2/60 p-5 flex items-center gap-4"
                >
                  <div className="w-14 h-14 border border-ink bg-paper overflow-hidden shrink-0 flex items-center justify-center">
                    {org.photoUrl ? (
                      <Image
                        src={org.photoUrl}
                        alt={org.name}
                        width={120}
                        height={120}
                        unoptimized
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="font-grotesk text-base font-bold text-ink">
                        {getInitials(org.name)}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-grotesk text-base font-bold text-ink truncate">
                      {org.name}
                    </div>
                    <p className="text-sm text-muted">
                      {DUTY_LABELS[org.duty || ''] || org.duty || 'Operations'}
                      {org.department ? `, ${org.department}` : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export function SwissVenueSection({
  venueName,
  venueAddress,
  mapEmbedUrl,
  contactEmail,
  contactPhone,
}: {
  venueName?: string;
  venueAddress?: string;
  mapEmbedUrl?: string;
  contactEmail?: string;
  contactPhone?: string;
}) {
  const venueQuery = [
    venueName || 'Tagore Engineering College Auditorium',
    venueAddress || 'Rathinamangalam, Chennai, Tamil Nadu',
  ]
    .filter(Boolean)
    .join(', ');
  const externalMapHref =
    mapEmbedUrl && !mapEmbedUrl.includes('/maps/embed')
      ? mapEmbedUrl
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venueQuery)}`;

  return (
    <section id="venue" className="border-b border-rule scroll-mt-28 md:scroll-mt-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-8 py-14 sm:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between">
            <div>
              <h2 className="font-grotesk text-2xl sm:text-4xl font-bold tracking-tight text-ink mb-4">
                {venueName || 'TAGORE ENGINEERING COLLEGE - 1ST FLOOR AUDITORIUM'}
              </h2>
              <p className="text-base text-muted leading-relaxed mb-6 flex items-start gap-2.5 max-w-2xl">
                <MapPin className="w-5 h-5 text-signal shrink-0 mt-0.5" aria-hidden="true" />
                <span>{venueAddress || 'Chennai, Tamil Nadu'}</span>
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-2">
              <a
                href={externalMapHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-7 bg-signal text-signal-ink text-sm font-medium shadow-hard-ink motion-safe:hover:translate-x-[2px] motion-safe:hover:translate-y-[2px] transition-transform motion-reduce:transition-none"
              >
                <span>Open Venue in Google Maps</span>
                <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              </a>
              <div className="font-mono text-sm text-muted space-y-1">
                {contactEmail && <div>{contactEmail}</div>}
                {contactPhone && <div>{contactPhone}</div>}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 min-h-[220px] border border-ink bg-paper-2 flex items-center justify-center relative overflow-hidden p-6">
            <svg
              className="pointer-events-none absolute inset-0 w-full h-full text-ink/15"
              viewBox="0 0 400 260"
              preserveAspectRatio="none"
              fill="none"
              aria-hidden="true"
            >
              <line x1="0" y1="130" x2="400" y2="130" stroke="currentColor" strokeWidth="1" />
              <line x1="200" y1="0" x2="200" y2="260" stroke="currentColor" strokeWidth="1" />
              <circle cx="200" cy="130" r="44" stroke="currentColor" strokeWidth="1" />
            </svg>
            <div className="relative z-10 text-center bg-paper border border-ink px-5 py-4">
              <div className="font-mono text-xs text-signal font-bold mb-1">
                CAMPUS COORDINATES
              </div>
              <div className="font-mono text-sm font-medium text-ink">
                12.8617° N, 80.1312° E
              </div>
              <div className="text-xs text-muted mt-1">
                Rathinamangalam, Chennai 600127
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
