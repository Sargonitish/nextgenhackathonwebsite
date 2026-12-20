import { redirect } from 'next/navigation';

export default function LegacyAdminCertificatesRedirect() {
  redirect('/certificates-admin');
}
