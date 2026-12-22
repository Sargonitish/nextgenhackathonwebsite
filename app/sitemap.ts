import type { MetadataRoute } from 'next';
import { getActiveEvent } from '@/lib/activeEvent';
import { getSiteUrl } from '@/lib/siteUrl';

export const dynamic = 'force-dynamic';

function slugifyTrack(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl().replace(/\/$/, '');
  const now = new Date();

  const baseEntries: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${siteUrl}/register`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${siteUrl}/certificate`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${siteUrl}/find-registration`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${siteUrl}/live`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.6,
    },
    {
      url: `${siteUrl}/results`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.6,
    },
    {
      url: `${siteUrl}/demo`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
  ];

  try {
    const event = await getActiveEvent();
    const tracks = Array.isArray(event?.tracks) ? event.tracks : [];
    const trackEntries: MetadataRoute.Sitemap = tracks
      .filter((t) => t?.title)
      .map((t) => ({
        url: `${siteUrl}/tracks/${slugifyTrack(t.title)}`,
        lastModified: event?.updatedAt ? new Date(event.updatedAt) : now,
        changeFrequency: 'weekly',
        priority: 0.75,
      }));
    return [...baseEntries, ...trackEntries];
  } catch {
    return baseEntries;
  }
}
