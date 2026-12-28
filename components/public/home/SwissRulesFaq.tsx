'use client';

import { useState, useMemo } from 'react';
import { ChevronDown } from 'lucide-react';
import { formatFeeLabel, type PaymentSettings } from '@/lib/paymentFormat';

interface RuleItem {
  title: string;
  detail: string;
}

interface FaqItem {
  _id?: string;
  question: string;
  answer: string;
  order?: number;
}

function parseRulesMarkdown(rulesText: string): RuleItem[] {
  if (!rulesText || !rulesText.trim()) return [];
  const lines = rulesText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('- ') || l.startsWith('* ') || /^\d+\./.test(l));

  return lines.map((line, idx) => {
    const clean = line.replace(/^[-*]\s+/, '').replace(/^\d+\.\s+/, '');
    const boldMatch = clean.match(/^\*\*(.+?)\*\*:?\s*(.*)$/);
    if (boldMatch) {
      return {
        title: boldMatch[1].replace(/:$/, '').trim(),
        detail: boldMatch[2].trim(),
      };
    }
    return {
      title: `Rule 0${idx + 1}`,
      detail: clean.replace(/\*\*/g, ''),
    };
  });
}

export function SwissRulesSection({
  rulesText,
  minTeamSize,
  maxTeamSize,
  payment,
}: {
  rulesText: string;
  minTeamSize: number;
  maxTeamSize: number;
  payment?: PaymentSettings;
}) {
  const rules = useMemo(() => parseRulesMarkdown(rulesText), [rulesText]);
  const isPaid = Boolean(payment?.isPaid && payment?.amount && payment.amount > 0);
  const feeLabel = isPaid ? formatFeeLabel(payment) : 'Free';

  return (
    <section id="rules" className="border-b border-rule scroll-mt-28 md:scroll-mt-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-8 py-14 sm:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5">
            <h2 className="font-grotesk text-3xl sm:text-5xl font-bold tracking-tight text-ink mb-4">
              Rules and Eligibility
            </h2>
            <p className="text-base sm:text-lg text-muted leading-relaxed mb-8">
              Open to undergraduate and postgraduate students from any
              recognized college or university. Bring your valid college ID card
              for campus check-in.
            </p>

            <div className="border border-ink bg-paper-2 p-5 space-y-3 text-sm">
              <div className="font-medium text-ink border-b border-rule pb-2">
                Quick Checklist
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted">Team Size</span>
                <span className="font-mono font-medium">
                  {minTeamSize} to {maxTeamSize} Members
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted">Registration Fee</span>
                <span className="font-mono font-medium text-signal">{feeLabel}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted">Check-in Method</span>
                <span className="font-mono font-medium">Team QR + College ID</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 border-t border-ink">
            {rules.map((rule, idx) => (
              <div
                key={`${rule.title}-${idx}`}
                className="py-6 border-b border-rule grid grid-cols-12 gap-4 items-start"
              >
                <span className="col-span-2 sm:col-span-1 font-mono text-sm font-bold text-signal pt-0.5">
                  {idx + 1 < 10 ? `0${idx + 1}` : idx + 1}
                </span>
                <div className="col-span-10 sm:col-span-11">
                  <h3 className="font-grotesk text-xl font-bold text-ink mb-2">
                    {rule.title}
                  </h3>
                  <p className="text-sm sm:text-base text-muted leading-relaxed">
                    {rule.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function SwissFaqSection({
  faqs,
  durationLabel = '24 Hours',
}: {
  faqs: FaqItem[];
  durationLabel?: string;
}) {
  const sorted = useMemo(
    () => [...faqs].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [faqs]
  );
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  if (sorted.length === 0) return null;

  return (
    <section id="faq" className="border-b border-rule scroll-mt-28 md:scroll-mt-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-8 py-14 sm:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5">
            <h2 className="font-grotesk text-3xl sm:text-5xl font-bold tracking-tight mb-4">
              Frequently Asked Questions
            </h2>
            <p className="text-base text-muted leading-relaxed">
              Everything you need to know before registering your team for the{' '}
              {durationLabel.toLowerCase()} sprint.
            </p>
          </div>

          <div className="lg:col-span-7 border-t border-ink">
            {sorted.map((faq, idx) => {
              const isOpen = openIndex === idx;
              const panelId = `faq-panel-${faq._id || idx}`;
              return (
                <div key={faq._id || idx} className="border-b border-rule">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="w-full py-4 flex items-center justify-between gap-4 text-left min-h-[52px]"
                  >
                    <span className="flex items-baseline gap-3 font-grotesk text-base sm:text-lg font-bold text-ink">
                      <span className="font-mono text-sm text-signal shrink-0">
                        {idx + 1 < 10 ? `0${idx + 1}` : idx + 1}
                      </span>
                      <span>{faq.question}</span>
                    </span>
                    <ChevronDown
                      className={`w-5 h-5 text-muted shrink-0 transition-transform motion-reduce:transition-none ${
                        isOpen ? 'rotate-180 text-signal' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div
                      id={panelId}
                      className="pb-5 pl-7 pr-4 text-sm sm:text-base text-muted leading-relaxed"
                    >
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
