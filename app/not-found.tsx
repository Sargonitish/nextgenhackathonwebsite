import { Suspense } from 'react';
import type { Metadata } from 'next';
import WarpIntro from '@/components/404/WarpIntro';

export const metadata: Metadata = {
  title: '404 — Lost in Hyperspace | HACKX 2026',
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <Suspense
      fallback={
        <main className="min-h-dvh bg-navy text-offwhite font-mono flex items-center justify-center p-6">
          <div className="border border-line bg-[#0c223f] p-8 shadow-hard max-w-md w-full space-y-4">
            <div className="font-display font-black text-6xl text-yellow">404</div>
            <h1 className="font-display font-bold text-2xl text-offwhite">
              Page not found
            </h1>
            <p className="text-xs text-offwhite/75">
              Initializing hyperspace recovery console...
            </p>
          </div>
        </main>
      }
    >
      <WarpIntro />
    </Suspense>
  );
}
