'use client';

import { motion } from 'framer-motion';
import { AlertCircle, ArrowRight, KeyRound, Lock, ShieldCheck, Smartphone } from 'lucide-react';
import { useRouter } from 'next/navigation';
import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';

import { createSupabaseBrowserClient } from '@/lib/supabase-browser';

type SetupState = {
  loading: boolean;
  enrolled: boolean;
  ownerEmail: string;
  qrDataUrl?: string;
};

export default function LoginPage() {
  const router = useRouter();
  const [setup, setSetup] = useState<SetupState>({
    loading: true,
    enrolled: false,
    ownerEmail: 'getsupport@nearmatch.in',
  });
  const [authTab, setAuthTab] = useState<'totp' | 'password'>('totp');
  const [email, setEmail] = useState('getsupport@nearmatch.in');
  const [password, setPassword] = useState('');
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [secondsLeft, setSecondsLeft] = useState<number>(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/totp', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data: { enrolled?: boolean; ownerEmail?: string; qrDataUrl?: string }) => {
        if (!active) return;
        const ownerEmail = data.ownerEmail || 'getsupport@nearmatch.in';
        setSetup({
          loading: false,
          enrolled: Boolean(data.enrolled),
          ownerEmail,
          qrDataUrl: data.qrDataUrl,
        });
        setEmail(ownerEmail);
      })
      .catch(() => {
        if (active) {
          setSetup((s) => ({ ...s, loading: false }));
          setError('Unable to reach local TOTP authentication endpoint.');
        }
      });

    return () => {
      active = false;
    };
  }, []);

  // Live 30-second rotation countdown matching RFC 6238 authenticator apps
  useEffect(() => {
    const update = () => {
      const nowSec = Math.floor(Date.now() / 1000);
      setSecondsLeft(30 - (nowSec % 30));
    };
    update();
    const id = setInterval(update, 500);
    return () => clearInterval(id);
  }, []);

  function handleDigitChange(index: number, raw: string) {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }

    const next = [...digits];
    const chars = clean.slice(0, 6 - index).split('');
    chars.forEach((ch, offset) => {
      next[index + offset] = ch;
    });
    setDigits(next);

    const nextFocus = Math.min(5, index + chars.length);
    inputRefs.current[nextFocus]?.focus();
  }

  function handleKeyDown(index: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = '';
      setDigits(next);
      inputRefs.current[index - 1]?.focus();
    }
  }

  function handlePaste(e: ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((ch, idx) => {
      next[idx] = ch;
    });
    setDigits(next);
    inputRefs.current[Math.min(5, pasted.length - 1)]?.focus();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();

    if (authTab === 'password') {
      const client = createSupabaseBrowserClient();
      if (!client) {
        setError('Supabase Auth is not configured in environment variables.');
        return;
      }
      const trimmed = email.trim().toLowerCase();
      if (trimmed !== setup.ownerEmail.toLowerCase()) {
        setError(`Access is restricted strictly to ${setup.ownerEmail}.`);
        return;
      }
      if (!password) {
        setError('Enter your owner password.');
        return;
      }
      setBusy(true);
      setError(null);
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
      return;
    }

    const code = digits.join('');
    if (code.length !== 6) {
      setError('Enter all 6 digits from your authenticator app.');
      return;
    }

    setBusy(true);
    setError(null);
    const res = await fetch('/api/auth/totp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), code }),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    setBusy(false);

    if (!res.ok || !data.ok) {
      setError(data.error || 'Invalid authenticator code.');
      setDigits(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
      return;
    }

    router.replace('/');
    router.refresh();
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-3 sm:p-6">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: 'easeOut' }}
        className="w-full max-w-md eng-card rounded-2xl p-4 sm:p-8 shadow-2xl space-y-6"
      >
        {/* Header */}
        <div className="flex items-center justify-between">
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
            TOTP 30s
          </span>
        </div>

        {/* Auth Mode Switcher */}
        <div className="grid grid-cols-2 rounded-xl border border-zinc-800 bg-zinc-950/80 p-1 gap-1">
          <button
            type="button"
            onClick={() => {
              setAuthTab('totp');
              setError(null);
            }}
            className={`rounded-lg py-2 text-xs font-medium transition-colors ${
              authTab === 'totp' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            30s Authenticator
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthTab('password');
              setError(null);
            }}
            className={`rounded-lg py-2 text-xs font-medium transition-colors ${
              authTab === 'password' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Owner Password
          </button>
        </div>

        {/* One-Time QR Code (ONLY displayed before first verified login) */}
        {authTab === 'totp' && !setup.loading && !setup.enrolled && setup.qrDataUrl ? (
          <div className="rounded-2xl border border-[#d1674a]/35 bg-[#d1674a]/[0.07] p-5 space-y-4">
            <div className="flex items-start gap-3">
              <Smartphone className="h-4 w-4 text-[#d1674a] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-xs font-semibold text-zinc-100">
                  One-Time Authenticator Pairing
                </p>
                <p className="text-[11px] text-zinc-300 leading-relaxed">
                  Scan this QR code once with <strong>iPhone Passwords</strong>,{' '}
                  <strong>Google Authenticator</strong>, or <strong>Microsoft Authenticator</strong>
                  . After your first 6-digit login, this QR code locks permanently and will never be
                  shown again.
                </p>
              </div>
            </div>
            <div className="flex justify-center">
              <div className="rounded-xl bg-white p-3 shadow-lg">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={setup.qrDataUrl}
                  alt="One-time NearMatch Admin Authenticator QR Code"
                  width={200}
                  height={200}
                  className="block rounded-md"
                />
              </div>
            </div>
          </div>
        ) : null}

        {authTab === 'totp' && !setup.loading && setup.enrolled ? (
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 flex items-center gap-2.5 text-xs text-emerald-200">
            <KeyRound className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>Authenticator paired &amp; QR permanently locked. Enter your live 6-digit code.</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400">
              Owner Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950/80 px-4 py-3 text-sm font-mono text-zinc-100 outline-none focus:border-[#d1674a] transition-colors"
              placeholder={setup.ownerEmail}
            />
          </div>

          {authTab === 'password' ? (
            <div className="space-y-2">
              <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400">
                Owner Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                disabled={busy}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950/80 px-4 py-3 text-sm text-zinc-100 outline-none focus:border-[#d1674a] transition-colors"
                placeholder="Enter your NearMatch owner password"
              />
            </div>
          ) : (
            /* 6-Digit Rotating Authenticator Code Boxes */
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400">
                  6-Digit Rotating Code
                </label>
                <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                  rotates in <span className="text-[#e88c72]">{secondsLeft}s</span>
                </span>
              </div>

              <div className="grid grid-cols-6 gap-1.5 sm:gap-2.5">
                {digits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      inputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={digit}
                    disabled={busy}
                    aria-label={`Authenticator digit ${idx + 1}`}
                    onChange={(e) => handleDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(idx, e)}
                    onPaste={handlePaste}
                    className="h-13 w-full rounded-xl border border-zinc-800 bg-zinc-950 text-center font-mono text-xl font-semibold text-zinc-50 outline-none focus:border-[#d1674a] focus:ring-1 focus:ring-[#d1674a]/40 transition-all tabular-nums"
                  />
                ))}
              </div>

              {/* Subtle 30-second rotation progress bar */}
              <div className="h-1 w-full rounded-full bg-zinc-900 overflow-hidden">
                <div
                  className="h-full bg-[#d1674a] transition-all duration-500"
                  style={{ width: `${Math.round((secondsLeft / 30) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {error ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
              <span>{error}</span>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={busy || setup.loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#d1674a] px-4 py-3 text-sm font-semibold text-white hover:bg-[#dc7458] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <span>
              {busy
                ? authTab === 'password'
                  ? 'Signing in…'
                  : 'Verifying 6-digit code…'
                : authTab === 'password'
                  ? 'Sign In to NearMatch Admin'
                  : setup.enrolled
                    ? 'Verify Code & Enter Portal'
                    : 'Verify First Code & Lock QR'}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="pt-5 border-t border-zinc-800/80 flex items-center justify-between text-[11px] font-mono text-zinc-500">
          <span>zero static password</span>
          <span>RFC 6238 · 30s TOTP</span>
        </div>
      </motion.div>
    </main>
  );
}
