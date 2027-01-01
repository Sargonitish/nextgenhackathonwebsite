'use client';

import { useEffect, useState } from 'react';
import { WifiOff, Wifi } from 'lucide-react';

/**
 * Displays a subtle top status bar whenever the browser goes offline or reconnects,
 * helpful on shaky auditorium Wi-Fi during desk check-in, judging, and registration.
 */
export default function NetworkStatusBanner() {
  const [isOffline, setIsOffline] = useState(false);
  const [justReconnected, setJustReconnected] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOffline(!window.navigator.onLine);

    let reconnectTimer: number | null = null;

    const handleOffline = () => {
      if (reconnectTimer) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      setJustReconnected(false);
      setIsOffline(true);
    };

    const handleOnline = () => {
      setIsOffline(false);
      setJustReconnected(true);
      reconnectTimer = window.setTimeout(() => {
        setJustReconnected(false);
      }, 3000);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
    };
  }, []);

  if (!isOffline && !justReconnected) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed top-0 inset-x-0 z-[100] px-4 py-2 text-center font-mono text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
        isOffline
          ? 'bg-amber-500 text-[#0A0B0F]'
          : 'bg-emerald-500 text-[#0A0B0F]'
      }`}
    >
      {isOffline ? (
        <>
          <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            You are offline. Reconnecting automatically; cached QR passes remain viewable.
          </span>
        </>
      ) : (
        <>
          <Wifi className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Back online. Connection restored.</span>
        </>
      )}
    </div>
  );
}
