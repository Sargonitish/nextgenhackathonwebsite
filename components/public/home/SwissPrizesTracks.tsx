import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { slugifyTrackTitle } from '@/lib/tracks';

interface PrizeItem {
  _id?: string;
  position: string;
  title: string;
  amount: string;
  perks: string;
  order?: number;
}

interface TrackItem {
  _id?: string;
  title: string;
  description: string;
  order?: number;
}

export function SwissPrizesSection({
  aboutTitle,
  aboutText,
  prizePool,
  durationLabel = '24 Hours',
  prizes,
}: {
  aboutTitle?: string;
  aboutText?: string;
  prizePool?: string;
  durationLabel?: string;
  prizes: PrizeItem[];
}) {
  const sortedPrizes = [...prizes].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  return (
    <section id="prizes" className="border-b border-rule scroll-mt-28 md:scroll-mt-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-8 py-14 sm:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div id="about" className="lg:col-span-5 scroll-mt-28 md:scroll-mt-20">
            <h2 className="font-grotesk text-3xl sm:text-5xl font-bold tracking-tight mb-4">
              {aboutTitle || 'Ignite The Spark of Creation'}
            </h2>
            <p className="text-base text-muted leading-relaxed mb-6">
              {aboutText}
            </p>
            <div className="grid grid-cols-2 gap-4 border-t border-rule pt-5">
              <div>
                <div className="font-mono text-2xl sm:text-3xl font-bold text-signal">
                  {prizePool || '₹1,20,000+'}
                </div>
                <div className="text-sm text-muted mt-1">Total prize pool</div>
              </div>
              <div>
                <div className="font-mono text-2xl sm:text-3xl font-bold text-ink">
                  {durationLabel}
                </div>
                <div className="text-sm text-muted mt-1">On-campus sprint</div>
              </div>
            </div>
          </div>

          {sortedPrizes.length > 0 && (
            <div className="lg:col-span-7 border border-ink bg-paper-2">
              <div className="px-5 py-3 border-b border-ink flex justify-between text-sm">
                <span className="font-medium text-ink">Prize Breakdown</span>
                <span className="text-muted">{sortedPrizes.length} award categories</span>
              </div>
              <div className="divide-y divide-rule">
                {sortedPrizes.map((prize, idx) => (
                  <div
                    key={prize._id || idx}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-3 mb-1">
                        <span className="font-mono text-sm font-medium px-2 py-0.5 border border-ink text-ink">
                          {prize.position}
                        </span>
                        <h3 className="font-grotesk text-lg font-bold text-ink">
                          {prize.title}
                        </h3>
                      </div>
                      <p className="text-sm text-muted">{prize.perks}</p>
                    </div>
                    <div className="font-mono text-xl font-bold text-signal shrink-0">
                      {prize.amount}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function SwissTracksSection({ tracks }: { tracks: TrackItem[] }) {
  const sortedTracks = [...tracks].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  return (
    <section id="tracks" className="border-b border-rule scroll-mt-28 md:scroll-mt-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-8 py-14 sm:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4">
            <h2 className="font-grotesk text-3xl sm:text-5xl font-bold tracking-tight mb-3">
              Four Tracks. One Sprint.
            </h2>
            <p className="text-base text-muted leading-relaxed">
              Choose a domain that fits your team. Click any track to view
              problem statements and judging criteria.
            </p>
          </div>

          <div className="lg:col-span-8 border-t border-ink">
            {sortedTracks.map((track, idx) => {
              const href = `/tracks/${slugifyTrackTitle(track.title)}`;
              return (
                <Link
                  key={track._id || idx}
                  href={href}
                  className="group grid grid-cols-12 items-start gap-4 py-6 border-b border-rule hover:bg-paper-2/80 transition-colors motion-reduce:transition-none px-2 min-h-[44px]"
                >
                  <span className="col-span-2 sm:col-span-1 font-mono text-sm pt-1 text-signal">
                    0{idx + 1}
                  </span>
                  <div className="col-span-8 sm:col-span-9">
                    <h3 className="font-grotesk text-xl font-bold text-ink mb-1">
                      {track.title}
                    </h3>
                    <p className="text-sm sm:text-base text-muted leading-relaxed">
                      {track.description}
                    </p>
                  </div>
                  <div className="col-span-2 flex justify-end pt-1">
                    <ArrowUpRight
                      className="w-5 h-5 text-signal motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5 transition-transform motion-reduce:transition-none"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
