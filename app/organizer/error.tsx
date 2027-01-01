'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RefreshCw, ArrowLeft } from 'lucide-react';

export default function OrganizerPortalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Organizer portal error:', error);
  }, [error]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#141720] p-6 text-center space-y-4">
        <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-400">
          <AlertTriangle className="w-5 h-5" aria-hidden="true" />
        </div>
        <h2 className="text-base font-semibold text-white">Organizer view interrupted</h2>
        <p className="text-xs text-neutral-400">
          A temporary error occurred in the organizer portal. Try again or return to your dashboard.
        </p>
        {error.digest && (
          <p className="font-mono text-[11px] text-neutral-500">Ref: {error.digest}</p>
        )}
        <div className="flex gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#EA580C] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Retry
          </button>
          <Link
            href="/organizer"
            className="flex-1 min-h-[42px] px-4 rounded-xl border border-white/15 bg-white/5 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
