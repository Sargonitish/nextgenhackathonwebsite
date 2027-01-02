import { redirect } from 'next/navigation';

export default async function LegacyAdminCertificatesRedirect({
  searchParams,
}: {
  searchParams?: Promise<{ event?: string | string[] }>;
}) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const rawEvent = Array.isArray(resolvedSearchParams?.event)
    ? resolvedSearchParams?.event[0]
    : resolvedSearchParams?.event;
  if (rawEvent && rawEvent.trim()) {
    redirect(`/certificates-admin?event=${encodeURIComponent(rawEvent.trim())}`);
  }
  redirect('/certificates-admin');
}
