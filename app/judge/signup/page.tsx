'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, KeyRound, Loader2, Lock, Mail, Scale, User } from 'lucide-react';
import { toast } from 'sonner';

export default function JudgeSignupPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [signupCode, setSignupCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const [autoApproved, setAutoApproved] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/judge/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          organization: organization.trim(),
          password,
          confirmPassword,
          signupCode: signupCode.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Registration failed');
        return;
      }
      setAutoApproved(Boolean(json.autoApproved));
      setDoneMessage(json.message || 'Application submitted!');
      toast.success(json.message || 'Application submitted!');
    } catch {
      toast.error('Network error during registration');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#0A0B0F] text-offwhite px-4 py-12 flex items-center justify-center">
      <div className="max-w-md w-full border border-rule bg-[#12141C] p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3 border-b border-rule pb-4">
          <div className="w-10 h-10 border border-signal/40 bg-signal/10 flex items-center justify-center text-signal">
            <Scale className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-signal">
              HackX Judging Panel
            </p>
            <h1 className="font-display text-xl font-bold">Judge Registration</h1>
          </div>
        </div>

        {doneMessage ? (
          <div className="space-y-4">
            <div className="border border-emerald-500/40 bg-emerald-500/10 p-4 flex items-start gap-3 font-mono text-xs text-emerald-200">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-400" aria-hidden="true" />
              <p>{doneMessage}</p>
            </div>
            <button
              type="button"
              onClick={() => router.push('/judge/login')}
              className="w-full min-h-[44px] bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              {autoApproved ? 'Sign In Now' : 'Go to Judge Login'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 font-mono text-xs">
            <div>
              <label htmlFor="judge-name" className="block text-offwhite/80 mb-1">
                Full Name <span className="text-red-400">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-offwhite/40 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="judge-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Dr. Ananya Rao"
                  className="w-full pl-9 pr-3 py-2.5 bg-[#0A0B0F] border border-rule text-offwhite focus:outline-none focus:border-signal"
                />
              </div>
            </div>

            <div>
              <label htmlFor="judge-email" className="block text-offwhite/80 mb-1">
                Email Address <span className="text-red-400">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-offwhite/40 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="judge-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="judge@company.com"
                  className="w-full pl-9 pr-3 py-2.5 bg-[#0A0B0F] border border-rule text-offwhite focus:outline-none focus:border-signal"
                />
              </div>
            </div>

            <div>
              <label htmlFor="judge-org" className="block text-offwhite/80 mb-1">
                Company / Organization (Optional)
              </label>
              <input
                id="judge-org"
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="Principal Engineer, TechCorp"
                className="w-full px-3 py-2.5 bg-[#0A0B0F] border border-rule text-offwhite focus:outline-none focus:border-signal"
              />
            </div>

            <div>
              <label htmlFor="judge-password" className="block text-offwhite/80 mb-1">
                Password (min 8 chars) <span className="text-red-400">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-offwhite/40 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="judge-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full pl-9 pr-3 py-2.5 bg-[#0A0B0F] border border-rule text-offwhite focus:outline-none focus:border-signal"
                />
              </div>
            </div>

            <div>
              <label htmlFor="judge-confirm" className="block text-offwhite/80 mb-1">
                Confirm Password <span className="text-red-400">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-offwhite/40 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="judge-confirm"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full pl-9 pr-3 py-2.5 bg-[#0A0B0F] border border-rule text-offwhite focus:outline-none focus:border-signal"
                />
              </div>
            </div>

            <div>
              <label htmlFor="judge-code" className="block text-offwhite/80 mb-1">
                Judge Invite Code (Optional)
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-offwhite/40 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="judge-code"
                  type="text"
                  value={signupCode}
                  onChange={(e) => setSignupCode(e.target.value)}
                  placeholder="Instant approval if provided by organizers"
                  className="w-full pl-9 pr-3 py-2.5 bg-[#0A0B0F] border border-rule text-offwhite focus:outline-none focus:border-signal"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] bg-signal text-[#0A0B0F] font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {submitting ? 'Submitting...' : 'Create Judge Account'}
            </button>
          </form>
        )}

        <div className="pt-3 border-t border-rule flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
          <Link href="/judge/login" className="text-signal hover:underline">
            Already approved? Sign in
          </Link>
          <Link href="/organizer/login" className="text-offwhite/65 hover:text-offwhite">
            Organizer Sign In
          </Link>
        </div>
      </div>
    </main>
  );
}
