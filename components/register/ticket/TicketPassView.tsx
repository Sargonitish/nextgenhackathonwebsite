'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Copy,
  Download,
  Check,
  ArrowLeft,
  RotateCcw,
  Printer,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  ReceiptPrinter,
  type ReceiptPrinterStage,
} from '@/components/shared/ReceiptPrinter';
import { JourneyStepper } from './JourneyStepper';

export interface TicketTeamMember {
  name?: string;
  isLeader?: boolean;
  college?: string;
  department?: string;
  year?: string | number;
  registerNumber?: string;
}

export interface TicketTeamData {
  teamId?: string;
  teamName?: string;
  track?: string;
  tableNumber?: string | null;
  paymentStatus?: string;
  checkedIn?: boolean;
  members?: TicketTeamMember[];
}

export interface TicketPassViewProps {
  teamId: string;
  eventName: string;
  team: TicketTeamData | null;
  qrDataUrl: string;
  loading: boolean;
  stage: ReceiptPrinterStage;
  onReprint: () => void;
}

export function TicketPassView({
  teamId,
  eventName,
  team,
  qrDataUrl,
  loading,
  stage,
  onReprint,
}: TicketPassViewProps) {
  const [copied, setCopied] = useState(false);

  const copyTeamId = async () => {
    try {
      await navigator.clipboard.writeText(teamId);
      setCopied(true);
      toast.success('Team ID copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Failed to copy Team ID');
    }
  };

  const downloadQr = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `QR-${encodeURIComponent(teamId)}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.success('QR Code downloaded as PNG');
  };

  return (
    <div className="min-h-screen bg-navy bg-[linear-gradient(to_right,rgba(242,239,230,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(242,239,230,0.06)_1px,transparent_1px)] bg-[size:48px_48px] text-offwhite py-8 sm:py-12 px-4 font-mono text-xs">
      <div className="max-w-2xl mx-auto flex flex-col items-center space-y-6">
        {/* Top Bar */}
        <div className="w-full flex items-center justify-between print:hidden">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-offwhite/60 hover:text-yellow transition-colors uppercase tracking-wider text-[11px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Home</span>
          </Link>

          <div className="flex items-center gap-3">
            {!loading && team && (
              <button
                type="button"
                onClick={onReprint}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-line text-offwhite/60 hover:text-yellow hover:border-yellow/50 transition-colors uppercase text-[10px]"
                title="Replay receipt feed animation"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Reprint</span>
              </button>
            )}
            <span className="hidden sm:inline text-[10px] text-offwhite/40 uppercase tracking-widest">
              [ ENTRY PASS TERMINAL ]
            </span>
          </div>
        </div>

        {/* Lifecycle Stepper */}
        {!loading && team && (
          <div className="w-full print:hidden">
            <JourneyStepper
              paymentStatus={team.paymentStatus === 'verified' ? 'verified' : 'free'}
              hasToken={true}
              checkedIn={Boolean(team.checkedIn)}
            />
          </div>
        )}

        {/* Interactive Thermal Receipt Printer */}
        <ReceiptPrinter.Root stage={stage} feedMotion="stepped">
          <ReceiptPrinter.Machine className="print:hidden">
            <ReceiptPrinter.Header>
              <div className="flex items-center gap-2 text-[10px] tracking-widest text-offwhite/60 uppercase">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    stage === 'complete'
                      ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                      : 'bg-yellow animate-pulse shadow-[0_0_8px_#FFD23F]'
                  }`}
                />
                <span>PASS-PRINTER {'//'} MK-II</span>
              </div>
              <span className="text-[10px] text-offwhite/40 uppercase tracking-wider">
                {team?.checkedIn ? '[CHECKED-IN]' : '[VERIFIED]'}
              </span>
            </ReceiptPrinter.Header>

            <ReceiptPrinter.Screen>
              <ReceiptPrinter.Status>
                {stage === 'processing' && 'Generating cryptographic pass...'}
                {stage === 'printing' && `Printing pass: ${team?.teamId || teamId}`}
                {stage === 'complete' && `Pass ready: ${team?.teamId || teamId}`}
              </ReceiptPrinter.Status>
            </ReceiptPrinter.Screen>
          </ReceiptPrinter.Machine>

          {/* Emerging Serrated Receipt Pass */}
          <ReceiptPrinter.Output>
            {team && (
              <ReceiptPrinter.Paper>
                {/* Receipt Title Stamp */}
                <div className="text-center space-y-1">
                  <div className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#141923]">
                    {eventName.toUpperCase()} {'//'} OFFICIAL ENTRY PASS
                  </div>
                  <div className="text-[10px] text-[#141923]/60 uppercase">
                    DESK CHECK-IN AUTHORIZATION SLIP
                  </div>
                </div>

                {/* Dashed Separator */}
                <div className="my-3.5 border-t border-dashed border-[#141923]/35" />

                {/* Team Metadata & Prominent Team ID */}
                <div className="text-center space-y-1">
                  <div className="text-xs font-bold uppercase tracking-wide">
                    TEAM: {team.teamName}
                  </div>
                  <div className="text-[11px] text-[#141923]/75 uppercase">
                    TRACK: {team.track}
                  </div>
                  <div className="pt-1.5 text-2xl sm:text-[26px] font-black tracking-[0.08em] text-[#0B1F3A]">
                    {team.teamId}
                  </div>
                </div>

                {/* Scannable QR Code */}
                <div className="my-4 flex justify-center">
                  <div className="p-2 border border-[#141923]/20 bg-[#F5F2E9]">
                    {qrDataUrl && (
                      <Image
                        src={qrDataUrl}
                        alt={`QR code for ${team.teamId}`}
                        width={200}
                        height={200}
                        className="block"
                        unoptimized
                      />
                    )}
                  </div>
                </div>

                {/* Dashed Separator */}
                <div className="my-3.5 border-t border-dashed border-[#141923]/35" />

                {/* Member Roster */}
                <div className="space-y-2 text-left">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#141923]/80">
                    <span>REGISTERED ROSTER ({team.members?.length || 0})</span>
                    <span>YEAR / REG</span>
                  </div>

                  <div className="space-y-2">
                    {team.members?.map((m, idx) => (
                      <div
                        key={idx}
                        className="flex items-start justify-between gap-2 text-[11px] leading-snug"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#141923] truncate">
                            {String(idx + 1).padStart(2, '0')}. {m.name}{' '}
                            {m.isLeader && (
                              <span className="ml-1 inline-block px-1 py-0.2 bg-[#141923] text-[#F5F2E9] text-[9px] font-bold tracking-wider">
                                LEADER
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#141923]/70 truncate">
                            {m.college} / {m.department}
                          </div>
                        </div>
                        <div className="text-right shrink-0 text-[10px] text-[#141923]/80">
                          <div>Yr {m.year}</div>
                          {m.registerNumber && (
                            <div className="font-bold">{m.registerNumber}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Dashed Separator */}
                <div className="my-4 border-t border-dashed border-[#141923]/35" />

                {/* Checksum Footer */}
                <div className="text-center space-y-2">
                  <div className="text-[10px] font-bold tracking-[0.12em] uppercase text-[#141923]/85">
                    TOKEN VERIFIED {'//'} SCAN AT DESK
                  </div>
                  <p className="text-[9px] text-[#141923]/60 leading-tight">
                    Present this QR badge and college ID card during check-in.
                  </p>
                  {/* Simulated thermal barcode footer */}
                  <div
                    aria-hidden="true"
                    className="mx-auto mt-2 flex h-5 w-44 items-stretch justify-center gap-[2px] opacity-80"
                  >
                    {[2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1, 2].map(
                      (w, i) => (
                        <span
                          key={i}
                          className="bg-[#141923]"
                          style={{ width: `${w * 2}px` }}
                        />
                      )
                    )}
                  </div>
                </div>
              </ReceiptPrinter.Paper>
            )}
          </ReceiptPrinter.Output>
        </ReceiptPrinter.Root>

        {/* Action Controls Dock */}
        {!loading && team && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3 print:hidden">
            <button
              type="button"
              onClick={downloadQr}
              className="px-5 py-2.5 bg-yellow text-navy font-mono text-xs font-bold uppercase tracking-wider border border-yellow shadow-[3px_3px_0_rgba(242,239,230,0.3)] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0_rgba(242,239,230,0.3)] transition-all flex items-center gap-2"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>DOWNLOAD QR BADGE (PNG)</span>
            </button>

            <button
              type="button"
              onClick={copyTeamId}
              className="px-5 py-2.5 border border-line bg-[#0c223f] hover:border-yellow text-offwhite font-mono text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-2"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4 text-yellow" aria-hidden="true" />
              )}
              <span>{copied ? 'COPIED TEAM ID' : 'COPY TEAM ID'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2.5 border border-line bg-navy hover:border-yellow text-offwhite/80 hover:text-yellow font-mono text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-2"
              title="Print physical pass copy"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">PRINT</span>
            </button>

            <Link
              href="/me"
              className="px-4 py-2.5 border border-line bg-[#0c223f] hover:border-yellow text-offwhite font-mono text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-2"
            >
              <span>PARTICIPANT HUB</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
