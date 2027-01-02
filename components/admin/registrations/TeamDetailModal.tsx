'use client';

import { useState, useEffect } from 'react';
import { X, Mail, Building2, Send, CheckCircle2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import HoldToConfirmButton from '@/components/shared/HoldToConfirmButton';
import ScrollFadeList from '@/components/shared/ScrollFadeList';

export function PaymentBadge({ team }: { team: RegistrationTeam }) {
  if (team.paymentStatus === 'pending') {
    return (
      <span
        className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30"
        title={team.paymentRef ? `UTR: ${team.paymentRef}` : undefined}
      >
        Pending (INR {team.paymentAmount || 0})
      </span>
    );
  }
  if (team.paymentStatus === 'verified') {
    return (
      <span
        className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
        title={team.paymentRef ? `UTR: ${team.paymentRef}` : undefined}
      >
        Verified (INR {team.paymentAmount || 0})
      </span>
    );
  }
  if (team.paymentStatus === 'rejected') {
    return (
      <span
        className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-500/20 text-red-400 border border-red-500/30"
        title={team.paymentRejectionReason || undefined}
      >
        Rejected
      </span>
    );
  }
  return <span className="px-2 py-0.5 rounded text-[10px] bg-neutral-800 text-neutral-400">Free</span>;
}

export function EmailBadge({ team }: { team: RegistrationTeam }) {
  if (team.emailStatus === 'sent') {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
        title={team.emailSentAt ? `Sent ${new Date(team.emailSentAt).toLocaleString()}` : 'Sent'}
      >
        <CheckCircle2 className="w-3 h-3" /> Sent
      </span>
    );
  }
  if (team.emailStatus === 'failed') {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-red-500/20 text-red-400 border border-red-500/30"
        title={team.emailLastError || 'Send failed'}
      >
        <AlertTriangle className="w-3 h-3" /> Failed
      </span>
    );
  }
  return <span className="px-2 py-0.5 rounded text-[10px] bg-neutral-800 text-neutral-400">Not sent</span>;
}

export interface RegistrationMember {
  name: string;
  email: string;
  phone: string;
  college: string;
  department: string;
  year: string | number;
  registerNumber?: string | null;
  isLeader?: boolean;
  present?: boolean;
}

export interface RegistrationTeam {
  _id: string;
  teamId: string;
  teamName: string;
  track: string;
  tableNumber?: string | null;
  leaderEmail: string;
  isGoogleVerified?: boolean;
  members?: RegistrationMember[];
  checkedIn?: boolean;
  checkedInAt?: string | null;
  checkedInBy?: { name?: string | null } | null;
  paymentStatus?: string;
  paymentAmount?: number;
  paymentRef?: string | null;
  paymentRejectionReason?: string | null;
  paymentScreenshotId?: string | null;
  paymentVerifiedBy?: { name?: string | null } | null;
  emailStatus?: string;
  emailSentAt?: string | null;
  emailLastError?: string | null;
  createdAt: string;
}

interface TeamDetailModalProps {
  team: RegistrationTeam | null;
  deleting: boolean;
  sendingTeamId: string | null;
  onClose: () => void;
  onDeleteTeam: (id: string) => void | Promise<void>;
  onSingleSend: (teamId: string) => void | Promise<void>;
  onTeamUpdated: (team: RegistrationTeam) => void;
  onRefresh: () => void;
}

export default function TeamDetailModal({
  team,
  deleting,
  sendingTeamId,
  onClose,
  onDeleteTeam,
  onSingleSend,
  onTeamUpdated,
  onRefresh,
}: TeamDetailModalProps) {
  const [paymentActionLoading, setPaymentActionLoading] = useState(false);
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [screenshotLoading, setScreenshotLoading] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    setScreenshotUrl(null);
    setRejectReason(team?.paymentRejectionReason || '');
  }, [team?._id, team?.paymentRejectionReason]);

  if (!team) return null;

  const handlePaymentAction = async (
    teamMongoId: string,
    action: 'verify' | 'reject',
    reason?: string
  ) => {
    setPaymentActionLoading(true);
    try {
      const res = await fetch(`/api/admin/teams/${teamMongoId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          ...(action === 'reject'
            ? { reason: reason || 'Payment could not be verified' }
            : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || `Failed to ${action} payment`);
        return;
      }
      if (data.team) {
        onTeamUpdated(data.team);
      }
      if (data.emailWarning) {
        toast.warning(data.emailWarning);
      } else {
        toast.success(action === 'verify' ? 'Payment verified!' : 'Payment rejected.');
      }
      onRefresh();
    } catch {
      toast.error(`Network error while trying to ${action} payment`);
    } finally {
      setPaymentActionLoading(false);
    }
  };

  const loadPaymentScreenshot = async (teamMongoId: string) => {
    setScreenshotLoading(true);
    setScreenshotUrl(null);
    try {
      const res = await fetch(`/api/admin/teams/${teamMongoId}/screenshot`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to load payment screenshot');
        return;
      }
      setScreenshotUrl(data.url);
    } catch {
      toast.error('Network error loading payment screenshot');
    } finally {
      setScreenshotLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[#12121c] p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div>
            <span className="text-[10px] text-primary uppercase font-bold tracking-wider">
              {team.teamId}
            </span>
            <h2 className="text-lg font-bold text-white">{team.teamName}</h2>
            <span className="text-xs text-neutral-400">Track: {team.track}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white"
            aria-label="Close team details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Check-in info */}
        <div className="p-3.5 rounded-xl border border-white/10 bg-black/40 flex items-center justify-between">
          <div>
            <span className="text-neutral-400 block text-[11px]">Desk Attendance:</span>
            <span className="text-white font-bold">
              {team.checkedIn ? 'Checked-In' : 'Pending Arrival'}
            </span>
            {team.checkedInAt && (
              <span className="text-[10px] text-neutral-500 block">
                At {new Date(team.checkedInAt).toLocaleString()}
                {team.checkedInBy?.name ? ` by ${team.checkedInBy.name}` : ''}
              </span>
            )}
          </div>
          <span className="text-xs text-neutral-400">
            Registered: {new Date(team.createdAt).toLocaleDateString()}
          </span>
        </div>

        {/* Payment Verification Panel (Paid Registrations) */}
        {team.paymentStatus && team.paymentStatus !== 'free' && (
          <div className="p-4 rounded-xl border border-white/10 bg-black/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-neutral-400 block text-[11px]">Payment Status:</span>
                <span className="text-white font-bold uppercase">
                  {team.paymentStatus}: INR {team.paymentAmount || 0}
                </span>
                {team.paymentRef && (
                  <div className="text-[11px] text-primary mt-0.5">
                    UTR: <code className="select-all">{team.paymentRef}</code>
                  </div>
                )}
                {team.paymentVerifiedBy?.name && (
                  <div className="text-[10px] text-neutral-400">
                    Reviewed by: {team.paymentVerifiedBy.name}
                  </div>
                )}
              </div>
              {team.paymentScreenshotId && (
                <button
                  type="button"
                  disabled={screenshotLoading}
                  onClick={() => loadPaymentScreenshot(team._id)}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-bold"
                >
                  {screenshotLoading ? 'Loading...' : 'View Payment Screenshot'}
                </button>
              )}
            </div>

            {screenshotUrl && (
              <div className="space-y-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={screenshotUrl}
                  alt="Payment Screenshot"
                  className="max-h-64 rounded-lg border border-white/15 object-contain bg-black"
                />
                <a
                  href={screenshotUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-[11px] text-primary underline"
                >
                  Open signed image in new tab
                </a>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
              {team.paymentStatus !== 'verified' && (
                <button
                  type="button"
                  disabled={paymentActionLoading}
                  onClick={() => handlePaymentAction(team._id, 'verify')}
                  className="px-3.5 py-2 rounded-lg bg-emerald-500 text-black font-bold hover:opacity-90 disabled:opacity-40"
                >
                  {paymentActionLoading ? 'Working...' : 'Verify & Send Ticket'}
                </button>
              )}
              <input
                type="text"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Rejection reason (if rejecting)"
                className="flex-1 min-w-[180px] px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-white text-xs"
              />
              {team.paymentStatus !== 'rejected' && (
                <button
                  type="button"
                  disabled={paymentActionLoading}
                  onClick={() => handlePaymentAction(team._id, 'reject', rejectReason)}
                  className="px-3.5 py-2 rounded-lg bg-red-500/20 text-red-300 border border-red-500/30 font-bold hover:bg-red-500/30 disabled:opacity-40"
                >
                  Reject Payment
                </button>
              )}
            </div>
          </div>
        )}

        {/* Member List */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold text-neutral-300 uppercase tracking-wider">
            Full Member Rosters
          </h3>
          <div className="border border-white/10 rounded-xl overflow-hidden bg-black/20">
            <ScrollFadeList className="max-h-72 divide-y divide-white/5">
              {team.members?.map((m, idx) => (
                <div key={idx} className="p-3.5 flex items-start justify-between text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">{m.name}</span>
                      {m.isLeader && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-primary/20 text-primary font-bold">
                          Leader
                        </span>
                      )}
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded ${
                          m.present
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-neutral-800 text-neutral-500'
                        }`}
                      >
                        {m.present ? 'Present' : 'Absent'}
                      </span>
                    </div>
                    <div className="text-[11px] text-neutral-400 mt-1 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <Mail className="w-3 h-3 text-neutral-500 shrink-0" aria-hidden="true" />
                        <span>{m.email}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-neutral-500">Phone:</span>
                        <span>{m.phone}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Building2 className="w-3 h-3 text-neutral-500 shrink-0" aria-hidden="true" />
                        <span>
                          {m.college} / {m.department} (Year {m.year})
                          {m.registerNumber ? ` / Reg: ${m.registerNumber}` : ''}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </ScrollFadeList>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="flex flex-wrap justify-between items-center gap-2 pt-4 border-t border-white/10">
          <HoldToConfirmButton
            label="Hold to Delete Team"
            holdingLabel="Keep Holding to Confirm..."
            disabled={deleting}
            onConfirm={() => onDeleteTeam(team._id)}
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={sendingTeamId === team.teamId}
              onClick={() => onSingleSend(team.teamId)}
              className="px-3.5 py-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-neutral-200 hover:text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {sendingTeamId === team.teamId
                  ? 'Sending...'
                  : team.emailStatus === 'sent'
                    ? 'Resend Email'
                    : 'Send Email'}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-white/10 text-white font-bold"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
