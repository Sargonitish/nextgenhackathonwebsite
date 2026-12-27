'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Download, Share, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'hackx_pwa_install_dismissed_until';
const HIDDEN_PREFIXES = ['/live', '/admin', '/organizer', '/checkin', '/certificates-admin', '/judging-admin', '/judge'];
const ANDROID_APK_URL =
  process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
  'https://github.com/Sargonitish/nextgenhackathonwebsite/releases/latest';

function isHiddenRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return HIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export default function PwaRegisterAndInstall() {
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Register global service worker for offline ticket & app-shell caching
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // Non-fatal if browser blocks SW
      });
    }

    // Do not prompt if already running as installed standalone app
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as { standalone?: boolean }).standalone);
    if (isStandalone) return;

    try {
      const until = Number(window.localStorage.getItem(DISMISS_KEY) || '0');
      if (until > Date.now()) return;
    } catch {}

    setDismissed(false);

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);

    // Detect iOS Safari and Android devices
    const ua = window.navigator.userAgent || '';
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    if (isIos && isSafari) {
      setShowIosTip(true);
    }
    if (/Android/i.test(ua)) {
      setIsAndroid(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    };
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    setDeferredPrompt(null);
    setShowIosTip(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now() + 7 * 24 * 60 * 60 * 1000));
    } catch {}
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
        setDismissed(true);
      }
    } catch {
      handleDismiss();
    }
  };

  if (dismissed || isHiddenRoute(pathname) || (!deferredPrompt && !showIosTip && !isAndroid)) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Install HackX mobile app"
      className="fixed bottom-20 md:bottom-5 left-3 right-3 md:left-auto md:right-5 md:max-w-sm z-40 print:hidden"
    >
      <div className="border border-signal/50 bg-[#12141C]/95 backdrop-blur-md p-3.5 shadow-2xl flex items-start gap-3 font-mono text-xs text-offwhite">
        <div className="w-9 h-9 shrink-0 border border-signal/40 bg-signal/10 flex items-center justify-center text-signal">
          <Smartphone className="w-4 h-4" aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="font-bold text-offwhite text-xs">Install HackX Mobile App</div>
          {deferredPrompt ? (
            <>
              <p className="text-[11px] text-offwhite/70 leading-snug">
                Fast full-screen access to your QR pass (offline), live timer, and check-in desk.
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="px-3 py-1.5 bg-signal text-[#0A0B0F] font-bold uppercase tracking-wider text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Install App
                </button>
                {isAndroid && (
                  <a
                    href={ANDROID_APK_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 border border-offwhite/25 text-offwhite/90 hover:border-signal hover:text-signal font-bold uppercase tracking-wider text-[11px] inline-flex items-center gap-1.5"
                  >
                    Download APK
                  </a>
                )}
              </div>
            </>
          ) : isAndroid ? (
            <>
              <p className="text-[11px] text-offwhite/70 leading-snug">
                Install the signed HackX Android app for live passes, check-in desk, and stage timer.
              </p>
              <a
                href={ANDROID_APK_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 px-3 py-1.5 bg-signal text-[#0A0B0F] font-bold uppercase tracking-wider text-[11px] inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Download APK
              </a>
            </>
          ) : (
            <p className="text-[11px] text-offwhite/70 leading-snug inline-flex items-center gap-1 flex-wrap">
              <span>Tap</span>
              <Share className="w-3.5 h-3.5 text-signal inline" aria-hidden="true" />
              <span>Share, then choose</span>
              <strong className="text-offwhite">Add to Home Screen</strong>.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install banner"
          className="p-1 text-offwhite/50 hover:text-offwhite cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
