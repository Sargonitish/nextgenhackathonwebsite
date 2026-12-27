'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, Lock, Mail, Scale, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import GoogleSignInButton, {
  type GoogleVerifiedUser,
} from '@/components/public/GoogleSignInButton';

export default function JudgeLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('/api/judge/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'password',
          email: email.trim(),
          password,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Login failed');
        return;
      }
      toast.success('Signed in to Judge Portal');
      router.replace('/judge');
    } catch {
      toast.error('Network error while signing in');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSuccess = async (gUser: GoogleVerifiedUser) => {
    setLoading(true);
    try {
      const res = await fetch('/api/judge/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'google',
          googleToken: gUser.token,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Google sign-in not authorized for judging');
        return;
      }
      toast.success('Signed in with Google');
      router.replace('/judge');
    } catch {
      toast.error('Network error during Google sign-in');
    } finally {
      setLoading(false);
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
            <h1 className="font-display text-xl font-bold">Judge Sign In</h1>
          </div>
        </div>

        <form onSubmit={handlePasswordLogin} className="space-y-4 font-mono text-xs">
          <div>
            <label htmlFor="judge-login-email" className="block text-offwhite/80 mb-1">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-offwhite/40 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                id="judge-login-email"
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
            <label htmlFor="judge-login-password" className="block text-offwhite/80 mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-offwhite/40 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                id="judge-login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full pl-9 pr-3 py-2.5 bg-[#0A0B0F] border border-rule text-offwhite focus:outline-none focus:border-signal"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[44px] bg-signal text-[#0A0B0F] font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            Sign In with Email
          </button>
        </form>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-rule" />
          <span className="px-3 font-mono text-[10px] uppercase text-offwhite/50">Or</span>
          <div className="flex-grow border-t border-rule" />
        </div>

        <GoogleSignInButton
          onSuccess={handleGoogleSuccess}
          label="Continue with Google (Approved Judges)"
        />

        <div className="border border-rule bg-[#0A0B0F] p-3.5 space-y-2 font-mono text-[11px]">
          <p className="text-offwhite/75 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-signal shrink-0" aria-hidden="true" />
            <span>Organizers granted Judging permission can sign in via the Organizer Portal:</span>
          </p>
          <Link
            href="/organizer/login?next=/judge"
            className="text-signal hover:underline inline-block font-bold"
          >
            Sign in as Organizer
          </Link>
        </div>

        <div className="pt-2 border-t border-rule flex items-center justify-between font-mono text-xs">
          <Link href="/judge/signup" className="text-signal hover:underline">
            Register as a Judge
          </Link>
          <Link href="/" className="text-offwhite/65 hover:text-offwhite">
            Back to Home
          </Link>
        </div>
      </div>
    </main>
  );
}
