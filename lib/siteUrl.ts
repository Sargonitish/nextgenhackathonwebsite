export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw || raw === 'undefined' || raw === 'null') {
    throw new Error(
      'Missing NEXT_PUBLIC_SITE_URL environment variable. Set it to your full https:// domain (or http://localhost:3000 locally).'
    );
  }
  return raw.replace(/\/+$/, '');
}
