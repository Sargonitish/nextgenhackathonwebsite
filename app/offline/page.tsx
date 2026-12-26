'use client';

import Link from 'next/link';
import { Home, QrCode, RefreshCw, WifiOff } from 'lucide-react';

export default function OfflinePage() {
  return (
    <main className="min-h-screen bg-[#0A0B0F] text-offwhite flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full border border-rule bg-[#12141C] p-8 text-center space-y-6">
        <div className="w-12 h-12 mx-auto border border-signal/40 bg-signal/10 flex items-center justify-center text-signal">
          <WifiOff className="w-6 h-6" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-widest text-signal">
            Offline Mode
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            You Are Currently Offline
          </h1>
          <p className="font-mono text-xs text-offwhite/70 leading-relaxed">
            This page requires an internet connection. If you previously opened your QR entry pass, it remains available offline.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[44px] w-full bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Try Again
          </button>

          <Link
            href="/me"
            className="min-h-[44px] w-full border border-rule bg-[#161923] text-offwhite font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 hover:border-signal"
          >
            <QrCode className="w-4 h-4" aria-hidden="true" />
            Open My Pass
          </Link>

          <Link
            href="/"
            className="min-h-[44px] w-full border border-rule text-offwhite/80 font-mono text-xs uppercase tracking-wider inline-flex items-center justify-center gap-2 hover:border-signal"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            Back to Home
          </Link>
        </div>
      </div>
    </main>
  );
}
