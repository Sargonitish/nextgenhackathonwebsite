'use client';

import Link from 'next/link';
import ScrambleText from '@/components/shared/ScrambleText';
import { DEFAULT_TRACKS, TrackItem, slugifyTrackTitle } from '@/lib/tracks';

export default function Tracks({ tracks = [] }: { tracks: TrackItem[] }) {
  const displayTracks: TrackItem[] = tracks.length > 0 ? tracks : DEFAULT_TRACKS;

  return (
    <section id="tracks" className="py-16 sm:py-20 max-w-[1280px] mx-auto px-4 sm:px-8 border-t border-line relative z-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Left Sticky Column Heading */}
        <div className="lg:col-span-4 lg:sticky lg:top-24">
          <h2 className="font-display font-black text-3xl sm:text-4xl text-offwhite tracking-tight">
            Innovation Tracks
          </h2>
          <p className="mt-3 font-mono text-xs sm:text-sm text-offwhite/70 leading-relaxed max-w-xs">
            Choose a technical domain engineered for runnable prototypes, live demos, and systems depth. Click any track to open its full specification page.
          </p>
        </div>

        {/* Right Column: Interactive Numbered Rows List */}
        <div className="lg:col-span-8 border-t border-b border-line divide-y divide-line">
          {displayTracks.map((track, idx) => {
            const trackNum = String(idx + 1).padStart(2, '0');
            const href = `/tracks/${slugifyTrackTitle(track.title)}`;
            return (
              <Link
                key={track._id || idx}
                href={href}
                aria-label={`View full specification page for ${track.title}`}
                className="w-full text-left group py-7 sm:py-9 px-2 sm:px-5 transition-colors duration-200 hover:bg-white/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-yellow flex items-center justify-between gap-4 sm:gap-6 cursor-pointer"
              >
                {/* Left: Track Number */}
                <div className="font-display font-black text-3xl sm:text-5xl text-offwhite/60 group-hover:text-yellow transition-colors shrink-0">
                  <ScrambleText text={trackNum} trigger="hover" durationMs={320} />
                </div>

                {/* Middle: Title & Description */}
                <div className="flex-1 pr-2 sm:pr-4">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h3 className="font-display font-bold text-xl sm:text-2xl text-offwhite group-hover:text-yellow transition-colors">
                      <ScrambleText text={track.title} trigger="hover" durationMs={380} />
                    </h3>
                    <span className="font-mono text-[10px] uppercase tracking-widest px-2 py-0.5 border border-line text-offwhite/60 group-hover:border-yellow/60 group-hover:text-yellow transition-colors">
                      [ View Spec ]
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-xs sm:text-sm text-offwhite/75 leading-relaxed max-w-2xl">
                    {track.description}
                  </p>
                </div>

                {/* Right: Sliding Arrow */}
                <div
                  aria-hidden="true"
                  className="font-mono text-2xl text-offwhite/65 group-hover:text-yellow group-hover:translate-x-2 transition-[color,transform] duration-200 shrink-0"
                >
                  →
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
