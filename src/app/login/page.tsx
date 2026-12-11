'use client';

import { motion } from 'framer-motion';
import { AlertCircle, ArrowRight, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { createSupabaseBrowserClient } from '@/lib/supabase-browser';

const EXPECTED_EMAIL = 'getsupport@nearmatch.in';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'signin' | 'setup'>('signin');
  const [email, setEmail] = useState(EXPECTED_EMAIL);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const client = createSupabaseBrowserClient();
  const isConfigured = client !== null;
  const isSetup = mode === 'setup';

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!client) {
      setError('Add NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local to enable owner sign-in.');
      return;
    }

    const trimmed = email.trim().toLowerCase();
    if (trimmed !== EXPECTED_EMAIL) {
      setError(`Access is restricted strictly to ${EXPECTED_EMAIL}.`);
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }

    if (isSetup) {
      if (password.length < 10) {
        setError('Choose a strong owner password with at least 10 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setBusy(true);
      setError(null);
      setNotice(null);
      const { data, error: signUpError } = await client.auth.signUp({
        email: trimmed,
        password,
      });
      setBusy(false);

      if (signUpError) {
        setError(signUpError.message);
        return;
      }

      if (data.session) {
        router.replace('/');
        router.refresh();
        return;
      }

      setNotice(
        `Owner account created for ${trimmed}. Check your inbox if email confirmation is enabled, then sign in.`,
      );
      setMode('signin');
      setPassword('');
      setConfirmPassword('');
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    const { error: signInError } = await client.auth.signInWithPassword({
      email: trimmed,
      password,
    });
    setBusy(false);

    if (signInError) {
      setError(signInError.message);
      return;
    }

    router.replace('/');
    router.refresh();
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
        className="w-full max-w-md eng-card rounded-2xl p-8 shadow-2xl"
      >
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#d1674a]/15 border border-[#d1674a]/35 flex items-center justify-center text-[#d1674a]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-mono uppercase tracking-[0.18em] text-zinc-400">
                NearMatch
              </p>
              <h1 className="text-lg font-semibold text-zinc-100">Owner Command Portal</h1>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/90 px-2.5 py-1 text-[11px] font-mono text-zinc-400">
            <Lock className="h-3 w-3 text-[#d1674a]" />
            Private
          </span>
        </div>

        {/* Mode Switcher: Sign In vs First-Time Owner Setup */}
        <div className="grid grid-cols-2 rounded-xl border border-zinc-800 bg-zinc-950/80 p-1 mb-6 gap-1">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
            className={`rounded-lg py-2 text-xs font-medium transition-colors ${
              !isSetup ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('setup');
              setError(null);
            }}
            className={`rounded-lg py-2 text-xs font-medium transition-colors ${
              isSetup ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            First-Time Setup
          </button>
        </div>

        {!isConfigured ? (
          <div className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200 leading-relaxed">
            <p className="font-medium text-amber-100 mb-1">Environment setup required</p>
            Copy <code className="font-mono text-amber-50">.env.example</code> to{' '}
            <code className="font-mono text-amber-50">.env.local</code> and fill in your Supabase
            anon key and service role key to connect live data.
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400">
              Owner Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              disabled={busy}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950/80 px-4 py-3 text-sm font-mono text-zinc-100 outline-none focus:border-[#d1674a] transition-colors"
              placeholder={EXPECTED_EMAIL}
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400">
              {isSetup ? 'Create Owner Password' : 'Password'}
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={isSetup ? 'new-password' : 'current-password'}
              disabled={busy}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950/80 px-4 py-3 text-sm text-zinc-100 outline-none focus:border-[#d1674a] transition-colors"
              placeholder={
                isSetup ? 'At least 10 characters (strong password)' : 'Enter owner account password'
              }
            />
          </div>

          {isSetup ? (
            <div className="space-y-2">
              <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400">
                Confirm Password
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                disabled={busy}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950/80 px-4 py-3 text-sm text-zinc-100 outline-none focus:border-[#d1674a] transition-colors"
                placeholder="Re-enter your password"
              />
            </div>
          ) : null}

          {notice ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
              <span>{notice}</span>
            </div>
          ) : null}

          {error ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
              <span>{error}</span>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={busy || !isConfigured}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#d1674a] px-4 py-3 text-sm font-semibold text-white hover:bg-[#dc7458] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <span>
              {busy
                ? isSetup
                  ? 'Creating owner account…'
                  : 'Verifying session…'
                : isSetup
                  ? 'Set Password & Enter Portal'
                  : 'Sign in to NearMatch Admin'}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-zinc-800/80 flex items-center justify-between text-[11px] font-mono text-zinc-500">
          <span>allowlist: {EXPECTED_EMAIL}</span>
          <span>v0.2 · phase 1</span>
        </div>
      </motion.div>
    </main>
  );
}
