'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { Sliders, Save, RefreshCw, AlertCircle, Key, Mail, IndianRupee, Upload } from 'lucide-react';
import { toast } from 'sonner';
import SelectDropdown from '@/components/shared/SelectDropdown';
import GoogleFormBackupCard from '@/components/admin/GoogleFormBackupCard';
import DistributionCheckpointsCard from '@/components/admin/DistributionCheckpointsCard';
import OpsWebhookCard from '@/components/admin/OpsWebhookCard';
import { parseIstDatetimeLocal, toIstDatetimeLocalValue } from '@/lib/istTime';

export default function SettingsPage() {
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event') || '';

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [eventData, setEventData] = useState<any>(null);

  // Settings State
  const [registrationOpen, setRegistrationOpen] = useState(true);
  const [registrationDeadline, setRegistrationDeadline] = useState('');
  const [maxTeams, setMaxTeams] = useState<number | ''>('');
  const [minTeamSize, setMinTeamSize] = useState(2);
  const [maxTeamSize, setMaxTeamSize] = useState(4);
  const [organizerSignupOpen, setOrganizerSignupOpen] = useState(true);
  const [organizerSignupCode, setOrganizerSignupCode] = useState('');

  // Email Settings State
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [confirmationMode, setConfirmationMode] = useState<'auto' | 'manual'>('manual');
  const [emailRecipients, setEmailRecipients] = useState<'leader' | 'all_members'>('leader');
  const [senderName, setSenderName] = useState('HACKX 2026 Team');
  const [replyTo, setReplyTo] = useState('');
  const [dailyLimit, setDailyLimit] = useState(450);
  const [eventDateText, setEventDateText] = useState('');
  const [smtpConfigured, setSmtpConfigured] = useState(true);
  const [sentToday, setSentToday] = useState(0);

  // Payment Settings State
  const [isPaid, setIsPaid] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [feeMode, setFeeMode] = useState<'per_team' | 'per_member'>('per_team');
  const [upiId, setUpiId] = useState('');
  const [upiQrUrl, setUpiQrUrl] = useState('');
  const [paymentInstructions, setPaymentInstructions] = useState('');
  const [uploadingQr, setUploadingQr] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    async function loadEvent() {
      try {
        const url = eventId
          ? `/api/admin/events/${eventId}?fields=name,slug,isActive,settings,emailSettings`
          : '/api/admin/events?fields=name,slug,isActive,settings,emailSettings';
        const res = await fetch(url);
        if (res.ok && active) {
          const data = await res.json();
          const target =
            data.event ||
            (data.events
              ? data.events.find((e: any) => e.isActive) || data.events[0]
              : null);
          if (target && active) {
            setEventData(target);
            const s = target.settings || {};
            setRegistrationOpen(s.registrationOpen ?? true);
            setRegistrationDeadline(toIstDatetimeLocalValue(s.registrationDeadline));
            setMaxTeams(s.maxTeams ?? '');
            setMinTeamSize(s.minTeamSize ?? 2);
            setMaxTeamSize(s.maxTeamSize ?? 4);
            setOrganizerSignupOpen(s.organizerSignupOpen ?? true);
            setOrganizerSignupCode(s.organizerSignupCode || '');
            const es = target.emailSettings || {};
            setEmailEnabled(Boolean(es.enabled));
            setConfirmationMode(es.confirmationMode === 'auto' ? 'auto' : 'manual');
            setEmailRecipients(es.recipients === 'all_members' ? 'all_members' : 'leader');
            setSenderName(es.senderName || 'HACKX 2026 Team');
            setReplyTo(es.replyTo || '');
            setDailyLimit(es.dailyLimit ?? 450);
            setEventDateText(es.eventDateText || '');
            const pay = s.payment || {};
            setIsPaid(Boolean(pay.isPaid));
            setPaymentAmount(Number(pay.amount) || 0);
            setFeeMode(pay.feeMode === 'per_member' ? 'per_member' : 'per_team');
            setUpiId(pay.upiId || '');
            setUpiQrUrl(pay.upiQrUrl || '');
            setPaymentInstructions(pay.instructions || '');
          }
        }
        const tplRes = await fetch(
          eventId ? `/api/admin/emails/templates?event=${eventId}` : '/api/admin/emails/templates'
        );
        if (tplRes.ok && active) {
          const tplData = await tplRes.json();
          setSmtpConfigured(Boolean(tplData.smtpConfigured));
          setSentToday(tplData.sentToday || 0);
        }
      } catch (err) {
        console.error('Error loading settings:', err);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadEvent();
    return () => {
      active = false;
    };
  }, [eventId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const idToUpdate = eventId || eventData?._id;
    if (!idToUpdate) {
      toast.error('No event edition selected');
      return;
    }

    if (minTeamSize < 1 || maxTeamSize < minTeamSize) {
      toast.error('Invalid team size configuration');
      return;
    }

    if (isPaid && (Number(paymentAmount) <= 0 || !upiId.trim() || !upiQrUrl.trim())) {
      toast.error('To enable Paid Mode, set Amount > 0, UPI ID, and upload the UPI QR code.');
      return;
    }

    let parsedDeadlineIso: string | null = null;
    if (registrationDeadline.trim()) {
      parsedDeadlineIso = parseIstDatetimeLocal(registrationDeadline);
      if (!parsedDeadlineIso) {
        toast.error('Invalid IST registration deadline format');
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/admin/events/${idToUpdate}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section: 'settings',
          data: {
            registrationOpen,
            registrationDeadline: parsedDeadlineIso,
            maxTeams: maxTeams === '' ? null : Number(maxTeams),
            minTeamSize: Number(minTeamSize),
            maxTeamSize: Number(maxTeamSize),
            organizerSignupOpen,
            organizerSignupCode: organizerSignupCode.trim() ? organizerSignupCode.trim() : null,
            payment: {
              isPaid,
              amount: Number(paymentAmount) || 0,
              feeMode,
              upiId: upiId.trim(),
              upiQrUrl: upiQrUrl.trim(),
              instructions: paymentInstructions.trim(),
            },
          },
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to update settings');
        return;
      }

      const emailRes = await fetch(`/api/admin/events/${idToUpdate}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section: 'emailSettings',
          data: {
            enabled: emailEnabled,
            confirmationMode,
            recipients: emailRecipients,
            senderName,
            replyTo: replyTo.trim() || null,
            dailyLimit: Number(dailyLimit) || 450,
            eventDateText,
          },
        }),
      });
      const eJson = await emailRes.json().catch(() => ({}));
      if (!emailRes.ok) {
        toast.error(eJson.error || 'Failed to save email settings');
        return;
      }
      if (eJson.event) setEventData(eJson.event);

      toast.success('Settings saved');
    } catch {
      toast.error('Network error saving settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-neutral-400 font-mono text-sm">
        <RefreshCw className="w-5 h-5 animate-spin mr-2 text-primary" />
        Loading event settings...
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
    <form onSubmit={handleSave} className="space-y-8 font-mono text-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Sliders className="w-5 h-5 text-primary" />
            Hackathon Operational Settings
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Configure registration deadlines, maximum capacity caps, and organizer access codes.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-primary hover:opacity-90 text-black font-bold flex items-center gap-2 shadow-lg shadow-primary/20 transition-all disabled:opacity-40"
        >
          {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          Save Settings
        </button>
      </div>

      {/* Registration Settings */}
      <div className="p-5 rounded-xl border border-white/10 bg-[#12121c] space-y-5">
        <h2 className="text-sm font-bold text-white">Student Registration Gates</h2>

        {/* Registration Toggle */}
        <div className="flex items-center justify-between p-3.5 rounded-xl border border-white/10 bg-black/40">
          <div>
            <span className="text-sm font-semibold text-white block">Accepting Registrations</span>
            <span className="text-neutral-400 text-[11px] block mt-0.5">
              When toggled off, the public `/register` form will show &quot;Registrations Closed&quot;.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setRegistrationOpen(!registrationOpen)}
            className={`w-12 h-6 rounded-full p-1 transition-colors ${
              registrationOpen ? 'bg-primary' : 'bg-neutral-700'
            }`}
          >
            <div
              className={`w-4 h-4 rounded-full bg-black transition-transform ${
                registrationOpen ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-neutral-400 mb-1">
              Hard Registration Deadline (IST)
            </label>
            <input
              type="datetime-local"
              value={registrationDeadline}
              onChange={(e) => setRegistrationDeadline(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white focus:outline-none focus:border-primary"
            />
            <span className="text-[10px] text-neutral-500 mt-1 block">
              Form automatically locks after this exact minute
            </span>
          </div>

          <div>
            <label className="block text-neutral-400 mb-1">
              Maximum Team Capacity Cap
            </label>
            <input
              type="number"
              value={maxTeams}
              onChange={(e) => setMaxTeams(e.target.value === '' ? '' : Number(e.target.value))}
              placeholder="e.g. 100 (leave blank for unlimited)"
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        {/* Team Size Rules */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="block text-neutral-400 mb-1">Minimum Team Size</label>
            <input
              type="number"
              min={1}
              max={10}
              value={minTeamSize}
              onChange={(e) => setMinTeamSize(Number(e.target.value))}
              required
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white focus:outline-none focus:border-primary"
            />
          </div>

          <div>
            <label className="block text-neutral-400 mb-1">Maximum Team Size</label>
            <input
              type="number"
              min={minTeamSize}
              max={10}
              value={maxTeamSize}
              onChange={(e) => setMaxTeamSize(Number(e.target.value))}
              required
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white focus:outline-none focus:border-primary"
            />
          </div>
        </div>
      </div>

      {/* Organizer Signup Controls */}
      <div className="p-5 rounded-xl border border-white/10 bg-[#12121c] space-y-5">
        <h2 className="text-sm font-bold text-white">Organizer Applications Access</h2>

        {/* Organizer Signup Toggle */}
        <div className="flex items-center justify-between p-3.5 rounded-xl border border-white/10 bg-black/40">
          <div>
            <span className="text-sm font-semibold text-white block">Allow Volunteer Sign-Ups</span>
            <span className="text-neutral-400 text-[11px] block mt-0.5">
              Enables the `/organizer/signup` portal for new student volunteers & faculty leads.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setOrganizerSignupOpen(!organizerSignupOpen)}
            className={`w-12 h-6 rounded-full p-1 transition-colors ${
              organizerSignupOpen ? 'bg-primary' : 'bg-neutral-700'
            }`}
          >
            <div
              className={`w-4 h-4 rounded-full bg-black transition-transform ${
                organizerSignupOpen ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div>
          <label className="block text-neutral-400 mb-1">
            Passcode Gate for Organizer Sign-Up (Optional)
          </label>
          <div className="relative max-w-sm">
            <Key className="absolute left-3 top-2.5 w-4 h-4 text-neutral-500" />
            <input
              type="text"
              value={organizerSignupCode}
              onChange={(e) => setOrganizerSignupCode(e.target.value)}
              placeholder="e.g. HACKXORG2026"
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white focus:outline-none focus:border-primary"
            />
          </div>
          <span className="text-[10px] text-neutral-500 mt-1 block">
            If set, organizers must enter this exact code during signup, preventing unauthorized requests.
          </span>
        </div>
      </div>

      {/* Email & Confirmation Settings */}
      <div className="p-5 rounded-xl border border-white/10 bg-[#12121c] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Mail className="w-4 h-4 text-primary" />
            Email &amp; Confirmation Settings (Gmail SMTP)
          </h2>
          <div className="flex items-center gap-2 text-[11px]">
            <span
              className={`px-2 py-0.5 rounded border ${
                smtpConfigured
                  ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                  : 'bg-red-500/20 text-red-400 border-red-500/30'
              }`}
            >
              {smtpConfigured ? 'SMTP Configured' : 'SMTP Not Configured'}
            </span>
            <span className="px-2 py-0.5 rounded border border-white/10 bg-black/40 text-neutral-300">
              Today: {sentToday} / {dailyLimit} sent
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between p-3.5 rounded-xl border border-white/10 bg-black/40">
          <div>
            <span className="text-sm font-semibold text-white block">Enable Participant Emails</span>
            <span className="text-neutral-400 text-[11px] block mt-0.5">
              Master switch for automatic confirmations and bulk dispatches.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setEmailEnabled(!emailEnabled)}
            className={`w-12 h-6 rounded-full p-1 transition-colors ${
              emailEnabled ? 'bg-primary' : 'bg-neutral-700'
            }`}
          >
            <div
              className={`w-4 h-4 rounded-full bg-black transition-transform ${
                emailEnabled ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-neutral-400 mb-1">Confirmation Mode</label>
            <SelectDropdown
              ariaLabel="Confirmation Mode"
              variant="admin"
              value={confirmationMode}
              onChange={(val) => setConfirmationMode(val as 'auto' | 'manual')}
              options={[
                { value: 'manual', label: 'Manual (Admin triggers send)' },
                { value: 'auto', label: 'Auto (Send immediately on registration)' },
              ]}
            />
          </div>
          <div>
            <label className="block text-neutral-400 mb-1">Recipients</label>
            <SelectDropdown
              ariaLabel="Email Recipients"
              variant="admin"
              value={emailRecipients}
              onChange={(val) => setEmailRecipients(val as 'leader' | 'all_members')}
              options={[
                { value: 'leader', label: 'Team Leader Only (Saves quota)' },
                { value: 'all_members', label: 'All Team Members' },
              ]}
            />
          </div>
          <div>
            <label className="block text-neutral-400 mb-1">Sender Display Name</label>
            <input
              type="text"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
            />
          </div>
          <div>
            <label className="block text-neutral-400 mb-1">Reply-To Email (Optional)</label>
            <input
              type="email"
              value={replyTo}
              onChange={(e) => setReplyTo(e.target.value)}
              placeholder="organizers@college.edu"
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
            />
          </div>
          <div>
            <label className="block text-neutral-400 mb-1">Daily Send Limit (Max 2000)</label>
            <input
              type="number"
              min={1}
              max={2000}
              value={dailyLimit}
              onChange={(e) => setDailyLimit(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
            />
          </div>
          <div>
            <label className="block text-neutral-400 mb-1">Event Date Label (for {`{{eventDate}}`})</label>
            <input
              type="text"
              value={eventDateText}
              onChange={(e) => setEventDateText(e.target.value)}
              placeholder="e.g. Oct 24-25, 2026"
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
            />
          </div>
        </div>
      </div>

      {/* Registration Fee & UPI Payment */}
      <div className="p-6 rounded-xl border border-white/10 bg-[#12121c] space-y-5 text-xs">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <IndianRupee className="w-4 h-4 text-primary" />
            Registration Fee &amp; UPI Payment
          </h2>
          <span className="text-[11px] text-neutral-400">
            {isPaid ? `Paid: INR ${paymentAmount} (${feeMode === 'per_member' ? 'per member' : 'per team'})` : 'Free Event'}
          </span>
        </div>

        <div className="flex items-center justify-between p-3.5 rounded-lg border border-white/10 bg-black/30">
          <div>
            <span className="text-sm font-bold text-white block">Enable Paid Registration (UPI)</span>
            <span className="text-[11px] text-neutral-400">
              Requires Amount &gt; 0, UPI ID, and UPI QR before enabling.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!isPaid && (Number(paymentAmount) <= 0 || !upiId.trim() || !upiQrUrl.trim())) {
                toast.error('Set Amount > 0, UPI ID, and upload a UPI QR first.');
                return;
              }
              setIsPaid(!isPaid);
            }}
            className={`w-12 h-6 rounded-full p-1 transition-colors ${
              isPaid ? 'bg-primary' : 'bg-neutral-700'
            }`}
          >
            <div
              className={`w-4 h-4 rounded-full bg-black transition-transform ${
                isPaid ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-neutral-400 mb-1">Fee Amount (INR)</label>
            <input
              type="number"
              min={0}
              value={paymentAmount}
              onChange={(e) => setPaymentAmount(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
            />
          </div>
          <div>
            <label className="block text-neutral-400 mb-1">Fee Mode</label>
            <SelectDropdown
              ariaLabel="Fee Mode"
              variant="admin"
              value={feeMode}
              onChange={(val) => setFeeMode(val as 'per_team' | 'per_member')}
              options={[
                { value: 'per_team', label: 'Per Team' },
                { value: 'per_member', label: 'Per Member' },
              ]}
            />
          </div>
          <div>
            <label className="block text-neutral-400 mb-1">Official UPI ID</label>
            <input
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="e.g. marvelzhack@okaxis"
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
            />
          </div>
          <div>
            <label className="block text-neutral-400 mb-1">Payment Instructions (Optional)</label>
            <input
              type="text"
              value={paymentInstructions}
              onChange={(e) => setPaymentInstructions(e.target.value)}
              placeholder="Include your team name in UPI remarks"
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2">
          {upiQrUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={upiQrUrl}
              alt="UPI QR Preview"
              className="w-24 h-24 rounded-lg border border-white/20 bg-white object-contain p-1"
            />
          )}
          <div className="space-y-2">
            <label className="block text-neutral-400">UPI QR Code Image</label>
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-white/15 bg-black/40 hover:border-primary cursor-pointer text-white">
              <Upload className="w-3.5 h-3.5 text-primary" />
              <span>{uploadingQr ? 'Uploading QR...' : upiQrUrl ? 'Replace UPI QR' : 'Upload UPI QR'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                disabled={uploadingQr}
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setUploadingQr(true);
                  try {
                    const fd = new FormData();
                    fd.append('file', file);
                    fd.append('eventSlug', eventData?.slug || 'common');
                    const r = await fetch('/api/admin/upload', { method: 'POST', body: fd });
                    const d = await r.json().catch(() => ({}));
                    if (!r.ok) {
                      toast.error(d.error || 'Failed to upload QR');
                      return;
                    }
                    setUpiQrUrl(d.url);
                    toast.success('UPI QR uploaded');
                  } catch {
                    toast.error('Network error uploading QR');
                  } finally {
                    setUploadingQr(false);
                  }
                }}
              />
            </label>
          </div>
        </div>
      </div>
    </form>
    <DistributionCheckpointsCard
      key={eventData?._id || eventId || 'none'}
      eventId={eventId || eventData?._id || ''}
      initialCheckpoints={eventData?.settings?.distributionCheckpoints}
    />
    <OpsWebhookCard eventId={eventId || eventData?._id || ''} />
    <GoogleFormBackupCard eventId={eventId || eventData?._id || ''} />
    </div>
  );
}
