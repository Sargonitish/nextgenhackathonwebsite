'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import ListEditor, { FieldConfig } from '@/components/admin/ListEditor';
import { RefreshCw } from 'lucide-react';

export default function TracksPage() {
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
    { name: 'title', label: 'Track Title', type: 'text', required: true, placeholder: 'e.g. AI & Intelligent Agents' },
    {
      name: 'description',
      label: 'Short Summary (List View)',
      type: 'textarea',
      rows: 2,
      required: true,
      placeholder: 'One-line summary shown on the landing page track row',
    },
    {
      name: 'icon',
      label: 'Lucide Icon Name',
      type: 'select',
      required: true,
      options: [
        { label: 'Bot (AI/Agents)', value: 'Bot' },
        { label: 'Shield (Security/FinTech)', value: 'Shield' },
        { label: 'Activity (HealthTech)', value: 'Activity' },
        { label: 'Cpu (Hardware/IoT)', value: 'Cpu' },
        { label: 'Globe (Web3/Open)', value: 'Globe' },
        { label: 'Code (General Software)', value: 'Code' },
        { label: 'Database (Cloud/Data)', value: 'Database' },
        { label: 'Smartphone (Mobile)', value: 'Smartphone' },
      ],
      defaultValue: 'Code',
    },
    {
      name: 'detailedDescription',
      label: 'Detailed Track Overview (Click Modal)',
      type: 'textarea',
      rows: 4,
      placeholder: 'Full description shown when a participant clicks this track...',
      helperText: 'Displayed at the top of the Track Specification Modal when clicked.',
    },
    {
      name: 'problemStatements',
      label: 'Problem Statements / Focus Areas',
      type: 'textarea',
      rows: 4,
      placeholder: 'Automated code review & CI/CD agents\nCampus academic advisor bot',
      helperText: 'Enter one problem statement or focus area per line.',
    },
    {
      name: 'deliverables',
      label: 'Expected Deliverables',
      type: 'textarea',
      rows: 3,
      placeholder: 'Working live demo\nPublic GitHub repository\n3-minute walkthrough video',
      helperText: 'Enter one required deliverable per line.',
    },
    {
      name: 'judgingCriteria',
      label: 'Judging Criteria',
      type: 'textarea',
      rows: 3,
      placeholder: 'Technical depth (30%)\nInnovation & usability (40%)\nDemo clarity (30%)',
      helperText: 'Enter one evaluation criterion per line.',
    },
    {
      name: 'prizeNote',
      label: 'Track Prize / Bounty Highlight',
      type: 'text',
      placeholder: 'e.g. Track Winner Bounty: ₹25,000 + Cloud Credits',
    },
    {
      name: 'resources',
      label: 'Starter Resources / APIs / Links',
      type: 'textarea',
      rows: 2,
      placeholder: 'e.g. Gemini API, LangGraph, Vercel AI SDK, Open Datasets',
    },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-neutral-400 font-mono text-sm">
        <RefreshCw className="w-5 h-5 animate-spin mr-2 text-primary" />
        Loading tracks...
      </div>
    );
  }

  return (
    <ListEditor
      key={eventData?._id || 'none'}
      title="Innovation Tracks"
      description="Hackathon themes and challenge categories available in the team registration dropdown."
      eventId={eventData?._id || ''}
      eventSlug={eventData?.slug || 'hackx'}
      section="tracks"
      initialItems={eventData?.tracks || []}
      fields={fields}
      itemTitleKey="title"
      itemSubtitleKey="description"
    />
  );
}
