import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/siteUrl';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl().replace(/\/$/, '');
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/admin/',
          '/admin',
          '/organizer/',
          '/organizer',
          '/checkin',
          '/register/success/',
          '/certificates-admin',
          '/auth/',
          '/me',
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
