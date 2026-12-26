import type { Metadata, Viewport } from 'next';
import { Space_Grotesk, Inter } from 'next/font/google';
import './globals.css';
import { getActiveEvent } from '@/lib/activeEvent';
import { Toaster } from 'sonner';
import { StudentAuthProvider } from '@/context/StudentAuthContext';
import ClarityScript from '@/components/shared/ClarityScript';
import GlobalSiteFooter from '@/components/public/GlobalSiteFooter';
import PwaRegisterAndInstall from '@/components/shared/PwaRegisterAndInstall';
import MobileAppTabBar from '@/components/shared/MobileAppTabBar';
import {
  DEFAULT_SEO,
  GSC_VERIFICATION_TOKEN,
  generateEventJsonLd,
  getSiteUrl,
} from '@/lib/seo';

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['500', '700'],
  variable: '--font-space-grotesk',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-inter',
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#0A0B0F',
  colorScheme: 'dark',
};

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = getSiteUrl();
  let eventName = DEFAULT_SEO.siteName;
  let description = DEFAULT_SEO.description;
  let faviconUrl: string | undefined = undefined;

  try {
    const event = await getActiveEvent();
    if (event) {
      if (event.name) eventName = event.name;
      if (event.content?.aboutText) {
        description = event.content.aboutText.slice(0, 160);
      }
      if (event.branding?.faviconUrl) {
        faviconUrl = event.branding.faviconUrl;
      }
    }
  } catch {
    // Database connection fallback during static generation or cold boot
  }

  const title = `${eventName}: 24-Hour Autonomous Agents Hackathon`;

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: title,
      template: `%s | ${eventName}`,
    },
    description,
    keywords: DEFAULT_SEO.keywords,
    authors: [{ name: eventName, url: siteUrl }],
    creator: eventName,
    publisher: eventName,
    formatDetection: {
      email: false,
      address: false,
      telephone: false,
    },
    alternates: {
      canonical: siteUrl,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
    openGraph: {
      type: 'website',
      locale: DEFAULT_SEO.locale,
      url: siteUrl,
      siteName: eventName,
      title,
      description,
      images: [
        {
          url: '/og-image.png',
          width: 1200,
          height: 630,
          alt: `${eventName}: 24-Hour Autonomous Agents Hackathon Chennai`,
          type: 'image/png',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ['/og-image.png'],
      creator: '@hackx_2026',
    },
    verification: {
      google: GSC_VERIFICATION_TOKEN,
    },
    icons: {
      icon: faviconUrl
        ? [
            { url: faviconUrl },
            { url: '/favicon.ico' },
            { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
          ]
        : [
            { url: '/favicon.ico' },
            { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
          ],
      apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    },
    manifest: '/site.webmanifest',
    appleWebApp: {
      capable: true,
      statusBarStyle: 'black-translucent',
      title: eventName,
    },
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let event = null;
  try {
    event = await getActiveEvent();
  } catch {
    // Fallback if db offline
  }

  const jsonLd = generateEventJsonLd(event);
  const plainEvent = event ? JSON.parse(JSON.stringify(event)) : null;
  const showGlobalFooter = Boolean(plainEvent && plainEvent.branding?.sections?.contact !== false);
  const footerEventName = plainEvent?.name || 'HackX 2026';

  return (
    <html lang="en-IN" className={`dark ${spaceGrotesk.variable} ${inter.variable}`}>
      <head>
        <meta charSet="utf-8" />
        <meta name="google-site-verification" content={GSC_VERIFICATION_TOKEN} />
        <link rel="dns-prefetch" href="https://fonts.googleapis.com" />
        <link rel="dns-prefetch" href="https://fonts.gstatic.com" />
        <link rel="dns-prefetch" href="https://res.cloudinary.com" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700..800&family=JetBrains+Mono:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <script
          defer
          src="https://cloud.umami.is/script.js"
          data-website-id="1810e8cf-21fa-4a24-9b0e-c7e01b747dba"
        />
      </head>
      <body className="min-h-screen bg-navy text-offwhite antialiased selection:bg-yellow selection:text-navy">
        <StudentAuthProvider>
          {children}
          {showGlobalFooter && (
            <GlobalSiteFooter
              eventName={footerEventName}
              venueName={plainEvent?.content?.venueName}
              venueAddress={plainEvent?.content?.venueAddress}
              contactEmail={plainEvent?.content?.contactEmail}
              socials={plainEvent?.content?.socials}
              builtBy={plainEvent?.content?.builtBy}
            />
          )}
          <MobileAppTabBar />
          <PwaRegisterAndInstall />
        </StudentAuthProvider>
        <Toaster position="top-right" richColors theme="dark" />
        <ClarityScript />
      </body>
    </html>
  );
}
