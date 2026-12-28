import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';

interface SponsorItem {
  _id?: string;
  name: string;
  logoUrl?: string;
  tier?: string;
  website?: string;
  websiteUrl?: string;
  order?: number;
}

interface GalleryItem {
  _id?: string;
  imageUrl: string;
  caption?: string;
  order?: number;
}

export function SwissSponsorsGallery({
  sponsors,
  gallery,
  showSponsors,
  showGallery,
}: {
  sponsors: SponsorItem[];
  gallery: GalleryItem[];
  showSponsors: boolean;
  showGallery: boolean;
}) {
  const sortedSponsors = [...sponsors].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const sortedGallery = [...gallery].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  if ((!showSponsors || sortedSponsors.length === 0) && (!showGallery || sortedGallery.length === 0)) {
    return null;
  }

  return (
    <section className="border-b border-rule">
      <div className="mx-auto max-w-7xl px-4 sm:px-8 py-14 sm:py-20 space-y-16">
        {showSponsors && sortedSponsors.length > 0 && (
          <div id="sponsors" className="scroll-mt-28 md:scroll-mt-20">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
              <h2 className="font-grotesk text-3xl sm:text-5xl font-bold tracking-tight">
                Sponsors and Partners
              </h2>
              <span className="text-sm text-muted">Supporting student builders</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 border-t border-l border-rule">
              {sortedSponsors.map((sponsor, idx) => {
                const rawHref = (sponsor.websiteUrl || sponsor.website || '').trim();
                const href = rawHref && rawHref !== '#' ? rawHref : '';
                const cardClass =
                  'group flex flex-col justify-between gap-5 p-6 sm:p-8 border-r border-b border-rule bg-paper-2/50 hover:bg-paper-2 transition-colors motion-reduce:transition-none min-h-[168px]';
                const content = (
                  <>
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-sans text-sm font-medium text-signal">
                        {sponsor.tier || 'Partner'}
                      </span>
                      {href ? (
                        <ArrowUpRight
                          className="w-5 h-5 text-muted group-hover:text-signal motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5 transition-transform motion-reduce:transition-none shrink-0"
                          aria-hidden="true"
                        />
                      ) : null}
                    </div>

                    <div className="flex items-center gap-4">
                      {sponsor.logoUrl ? (
                        <div className="relative h-14 w-28 shrink-0 border border-rule bg-paper overflow-hidden flex items-center justify-center">
                          <Image
                            src={sponsor.logoUrl}
                            alt={sponsor.name}
                            width={200}
                            height={80}
                            unoptimized
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : null}
                      <span className="font-grotesk text-2xl font-bold text-ink">
                        {sponsor.name}
                      </span>
                    </div>
                  </>
                );

                return href ? (
                  <a
                    key={sponsor._id || idx}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cardClass}
                  >
                    {content}
                  </a>
                ) : (
                  <div key={sponsor._id || idx} className={cardClass}>
                    {content}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {showGallery && sortedGallery.length > 0 && (
          <div id="gallery" className="scroll-mt-28 md:scroll-mt-20">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
              <h2 className="font-grotesk text-3xl sm:text-5xl font-bold tracking-tight">
                Inside the Arena
              </h2>
              <span className="text-sm text-muted">
                Previous editions and campus moments
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {sortedGallery.map((item, idx) => (
                <figure key={item._id || idx} className="border border-rule bg-paper-2">
                  <div className="relative aspect-[4/3] overflow-hidden bg-rule">
                    <Image
                      src={item.imageUrl}
                      alt={item.caption || 'HackX gallery moment'}
                      width={800}
                      height={600}
                      loading="lazy"
                      unoptimized
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  {item.caption && (
                    <figcaption className="p-3 text-sm text-muted leading-snug">
                      {item.caption}
                    </figcaption>
                  )}
                </figure>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
