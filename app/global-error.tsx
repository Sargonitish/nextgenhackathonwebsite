'use client';

import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Global error boundary caught:', error);
  }, [error]);

  return (
    <html lang="en-IN" className="dark">
      <body className="min-h-screen bg-[#0A0B0F] text-[#F5F2E9] flex items-center justify-center px-4 py-12 font-sans antialiased">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#12141C] p-6 sm:p-8 text-center space-y-5">
          <h1 className="font-mono text-lg font-bold text-white">Application Recovery</h1>
          <p className="text-sm text-neutral-400">
            A critical display error occurred. Click below to reload cleanly.
          </p>
          {error.digest && (
            <p className="font-mono text-[11px] text-neutral-500">Reference: {error.digest}</p>
          )}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => reset()}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#E6F000] text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Reload Page
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              className="flex-1 min-h-[44px] px-4 rounded-xl border border-white/15 bg-white/5 text-white font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center"
            >
              Go Home
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
