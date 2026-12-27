'use client';

import { useSearchParams } from 'next/navigation';
import JudgingConsole from '@/components/admin/JudgingConsole';

export default function AdminJudgingPage() {
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event') || '';
  return (
    <div className="max-w-6xl mx-auto">
      <JudgingConsole eventIdParam={eventId} />
    </div>
  );
}
