import { redirect } from 'next/navigation';

export default function LegacyAdminCertificatesRedirect({
  searchParams,
}: {
  searchParams?: { event?: string | string[] };
}) {
  const rawEvent = Array.isArray(searchParams?.event)
    ? searchParams?.event[0]
    : searchParams?.event;
  if (rawEvent && rawEvent.trim()) {
    redirect(`/certificates-admin?event=${encodeURIComponent(rawEvent.trim())}`);
  }
  redirect('/certificates-admin');
}
