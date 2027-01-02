'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Home, QrCode, RefreshCw, Users, WifiOff } from 'lucide-react';
import { loadOfflinePass, type OfflinePassData } from '@/lib/offlinePassCache';

function formatCachedTime(iso: string): string {
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return 'Recently';
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Recently';
  }
}

export default function OfflinePage() {
  const [cachedPass, setCachedPass] = useState<OfflinePassData | null>(null);
  const [checkedCache, setCheckedCache] = useState(false);

  useEffect(() => {
    setCachedPass(loadOfflinePass());
    setCheckedCache(true);
  }, []);

  return (
    <main className="min-h-screen bg-[#0A0B0F] text-offwhite flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full border border-rule bg-[#12141C] p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto border border-signal/40 bg-signal/10 flex items-center justify-center text-signal">
            <WifiOff className="w-6 h-6" aria-hidden="true" />
          </div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-signal">
            Offline Mode
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            {cachedPass ? 'Offline Entry Pass Ready' : 'You Are Currently Offline'}
          </h1>
          <p className="font-mono text-xs text-offwhite/70 leading-relaxed">
            {cachedPass
              ? 'No internet connection detected. Your saved QR pass is ready to scan at the check-in desk.'
              : 'This page requires an internet connection. Open your QR entry pass once while online to keep it available offline.'}
          </p>
        </div>

        {checkedCache && cachedPass && (
          <section
            aria-label="Cached offline QR entry pass"
            className="bg-white text-[#0A0B0F] border-2 border-[#0A0B0F] p-5 space-y-4"
          >
            <div className="text-center space-y-1 border-b border-dashed border-[#0A0B0F]/30 pb-3">
              <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#0A0B0F]/70">
                {cachedPass.eventName}
              </p>
              <p className="font-mono text-2xl font-black tracking-wider text-[#0A0B0F]">
                {cachedPass.teamId}
              </p>
              <p className="font-display text-base font-bold text-[#0A0B0F]">
                {cachedPass.teamName || 'Registered Team'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1 font-mono text-[11px] font-bold uppercase">
                {cachedPass.track && (
                  <span className="px-2 py-0.5 border border-[#0A0B0F] bg-[#F5F2E9] text-[#0A0B0F]">
                    {cachedPass.track}
                  </span>
                )}
                <span className="px-2 py-0.5 bg-[#0A0B0F] text-white">
                  Table: {cachedPass.tableNumber || 'TBA'}
                </span>
              </div>
            </div>

            <div className="flex justify-center">
              <div className="p-2 bg-white border border-[#0A0B0F]/20">
                <Image
                  src={cachedPass.qrDataUrl}
                  alt={`Offline QR code for ${cachedPass.teamId}`}
                  width={240}
                  height={240}
                  className="block w-56 h-56 sm:w-60 sm:h-60 object-contain"
                  unoptimized
                />
              </div>
            </div>

            {cachedPass.members.length > 0 && (
              <div className="border-t border-dashed border-[#0A0B0F]/30 pt-3 space-y-1.5">
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0A0B0F]/70 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" aria-hidden="true" />
                  Team Members ({cachedPass.members.length})
                </p>
                <ul className="space-y-1 font-mono text-xs text-[#0A0B0F]">
                  {cachedPass.members.map((member, idx) => (
                    <li key={`${member.name}-${idx}`} className="flex items-center justify-between gap-2">
                      <span className="truncate">{member.name}</span>
                      {member.isLeader && (
                        <span className="px-1.5 py-0.5 bg-[#0A0B0F] text-white text-[9px] font-bold uppercase shrink-0">
                          Leader
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <p className="text-center font-mono text-[10px] uppercase tracking-wider text-[#0A0B0F]/65 border-t border-dashed border-[#0A0B0F]/30 pt-2.5">
              Cached locally: {formatCachedTime(cachedPass.savedAt)}
            </p>
          </section>
        )}

        <div className="flex flex-col gap-2.5 pt-1">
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
