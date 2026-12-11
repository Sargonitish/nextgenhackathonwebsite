'use client';

import { useMemo, useState, KeyboardEvent } from 'react';

export interface ScheduleItem {
  _id?: string;
  day: string;
  time: string;
  title: string;
  description: string;
  order?: number;
}

export default function SwissSchedule({
  schedule,
  title = '24-Hour Schedule',
  subtitle = 'From check-in breakfast and architecture mentorship to midnight pizza and live jury demos.',
}: {
  schedule: ScheduleItem[];
  title?: string;
  subtitle?: string;
}) {
  const days = useMemo(() => {
    const unique = Array.from(new Set(schedule.map((item) => item.day)));
    return unique.length > 0 ? unique : ['Day 1'];
  }, [schedule]);

  const [selectedDay, setSelectedDay] = useState<string>(days[0]);

  const filtered = useMemo(
    () =>
      schedule
        .filter((item) => item.day === selectedDay)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [schedule, selectedDay]
  );

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSelectedDay(days[(idx + 1) % days.length]);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSelectedDay(days[(idx - 1 + days.length) % days.length]);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setSelectedDay(days[0]);
    } else if (e.key === 'End') {
      e.preventDefault();
      setSelectedDay(days[days.length - 1]);
    }
  };

  return (
    <section id="schedule" className="border-b border-rule scroll-mt-28 md:scroll-mt-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-8 py-14 sm:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4">
            <h2 className="font-grotesk text-3xl sm:text-5xl font-bold tracking-tight mb-3">
              {title}
            </h2>
            <p className="text-base text-muted leading-relaxed">
              {subtitle}
            </p>
          </div>

          <div className="lg:col-span-8">
            {/* WAI-ARIA Tablist */}
            <div
              role="tablist"
              aria-label="Schedule days"
              className="mb-8 border-b border-rule flex flex-wrap gap-2"
            >
              {days.map((day, idx) => {
                const count = schedule.filter((i) => i.day === day).length;
                const isSelected = selectedDay === day;
                const slug = day.replace(/\s+/g, '-').toLowerCase();
                return (
                  <button
                    key={day}
                    id={`tab-${slug}`}
                    role="tab"
                    type="button"
                    aria-selected={isSelected}
                    aria-controls={`panel-${slug}`}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => setSelectedDay(day)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className={`min-h-[44px] px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                      isSelected
                        ? 'border-signal text-ink font-bold'
                        : 'border-transparent text-muted hover:text-ink'
                    }`}
                  >
                    {day} ({count})
                  </button>
                );
              })}
            </div>

            <div
              id={`panel-${selectedDay.replace(/\s+/g, '-').toLowerCase()}`}
              role="tabpanel"
              aria-labelledby={`tab-${selectedDay.replace(/\s+/g, '-').toLowerCase()}`}
              className="space-y-0"
            >
              {filtered.map((item, idx) => {
                const isLast = idx === filtered.length - 1;
                return (
                  <div key={item._id || idx} className="flex flex-row items-stretch">
                    <div className="flex flex-col items-center mr-5 sm:mr-7 shrink-0 pt-1.5">
                      <div
                        className={`relative z-10 w-3 h-3 border-2 ${
                          idx === 0 ? 'bg-signal border-signal' : 'bg-paper border-ink'
                        }`}
                        aria-hidden="true"
                      />
                      {!isLast && (
                        <div className="w-px flex-1 bg-rule mt-2" aria-hidden="true" />
                      )}
                    </div>

                    <div className={`flex-1 ${isLast ? 'pb-2' : 'pb-8'}`}>
                      <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4 mb-1.5">
                        <span className="font-mono text-sm font-medium text-signal shrink-0">
                          {item.time}
                        </span>
                        <h3 className="font-grotesk text-lg sm:text-xl font-bold text-ink">
                          {item.title}
                        </h3>
                      </div>
                      <p className="text-sm sm:text-base text-muted leading-relaxed max-w-2xl">
                        {item.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
