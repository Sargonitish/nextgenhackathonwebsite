import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Certificate Studio',
  robots: {
    index: false,
    follow: false,
  },
};

export default function CertificatesAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
