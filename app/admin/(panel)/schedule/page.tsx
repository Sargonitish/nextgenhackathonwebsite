'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import ListEditor, { FieldConfig } from '@/components/admin/ListEditor';
import { RefreshCw } from 'lucide-react';

export default function SchedulePage() {
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event') || '';

  const [loading, setLoading] = useState(true);
  const [eventData, setEventData] = useState<any>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    async function load() {
      try {
        const url = eventId ? `/api/admin/events/${eventId}` : '/api/admin/events';
        const res = await fetch(url);
        if (res.ok && active) {
          const data = await res.json();
          const target =
            data.event ||
            (data.events
              ? data.events.find((e: any) => e.isActive) || data.events[0]
              : null);
          if (active) setEventData(target);
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [eventId]);

  const fields: FieldConfig[] = [
    { name: 'day', label: 'Day / Phase', type: 'text', required: true, placeholder: 'e.g. Day 1 / Nov 14' },
    { name: 'time', label: 'Time Window', type: 'text', required: true, placeholder: 'e.g. 09:00 AM - 10:30 AM' },
    { name: 'title', label: 'Activity Title', type: 'text', required: true, placeholder: 'e.g. Opening Ceremony & Keynote' },
    { name: 'description', label: 'Activity Details / Location', type: 'textarea', placeholder: 'Auditorium main hall. Briefing on scoring rubric.' },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-neutral-400 font-mono text-sm">
        <RefreshCw className="w-5 h-5 animate-spin mr-2 text-primary" />
        Loading schedule...
      </div>
    );
  }

  return (
    <ListEditor
      key={eventData?._id || 'none'}
      title="Event Schedule Timeline"
      description="Vertical timeline of hackathon milestones grouped by day and time."
      eventId={eventData?._id || ''}
      eventSlug={eventData?.slug || 'hackx'}
      section="schedule"
      initialItems={eventData?.schedule || []}
      fields={fields}
      itemTitleKey="title"
      itemSubtitleKey="time"
    />
  );
}
