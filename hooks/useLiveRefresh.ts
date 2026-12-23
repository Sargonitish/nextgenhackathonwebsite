'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

interface UseLiveRefreshOptions {
  /** Async function to call on each background refresh */
  onRefresh: () => Promise<void> | void;
  /** Polling interval in ms when tab is visible (default: 10000) */
  intervalMs?: number;
  /** Whether auto-refresh starts enabled (default: true) */
  initialEnabled?: boolean;
}

export function useLiveRefresh({
  onRefresh,
  intervalMs = 10_000,
  initialEnabled = true,
}: UseLiveRefreshOptions) {
  const [liveEnabled, setLiveEnabled] = useState(initialEnabled);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number>(() => Date.now());
  const [secondsAgo, setSecondsAgo] = useState(0);

  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const inFlightRef = useRef(false);

  const triggerRefresh = useCallback(async () => {
    if (inFlightRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    inFlightRef.current = true;
    setIsSyncing(true);
    try {
      await onRefreshRef.current();
      setLastUpdatedAt(Date.now());
      setSecondsAgo(0);
    } finally {
      inFlightRef.current = false;
      setIsSyncing(false);
    }
  }, []);

  // Poll only while enabled and tab is visible
  useEffect(() => {
    if (!liveEnabled) return;

    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      triggerRefresh();
    }, intervalMs);

    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        triggerRefresh();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [liveEnabled, intervalMs, triggerRefresh]);

  // Update "Xs ago" label gently every 5s
  useEffect(() => {
    const tick = setInterval(() => {
      setSecondsAgo(Math.max(0, Math.floor((Date.now() - lastUpdatedAt) / 1000)));
    }, 5000);
    return () => clearInterval(tick);
  }, [lastUpdatedAt]);

  const markUpdated = useCallback(() => {
    setLastUpdatedAt(Date.now());
    setSecondsAgo(0);
  }, []);

  const updatedLabel =
    secondsAgo < 5
      ? 'Just now'
      : secondsAgo < 60
        ? `${secondsAgo}s ago`
        : `${Math.floor(secondsAgo / 60)}m ago`;

  return {
    liveEnabled,
    setLiveEnabled,
    toggleLive: () => setLiveEnabled((prev) => !prev),
    isSyncing,
    lastUpdatedAt,
    updatedLabel,
    triggerRefresh,
    markUpdated,
  };
}
