'use client';

import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import {
  ArrowLeft,
  Award,
  Check,
  Copy,
  Edit3,
  Globe,
  ImagePlus,
  Mail,
  MapPin,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type ChangeEvent, type MouseEvent } from 'react';

import { ConstellationCanvas } from '@/components/constellation-canvas';

type DirectorProfile = {
  fullName: string;
  title: string;
  company: string;
  location: string;
  email: string;
  headline: string;
  manifesto: string;
  avatarDataUrl: string | null;
  gallery: Array<{ id: string; dataUrl: string; caption: string }>;
  highlights: Array<{ label: string; value: string; note: string }>;
  milestones: Array<{ date: string; title: string; detail: string }>;
};

const STORAGE_KEY = 'nearmatch_director_portfolio_v1';

const DEFAULT_PROFILE: DirectorProfile = {
  fullName: 'Avnish Yadav',
  title: 'Founder & Director',
  company: 'NearMatch',
  location: 'India',
  email: 'getsupport@nearmatch.in',
  headline: 'Building warm, honest human connections — engineered for real people.',
  manifesto:
    'NearMatch was created with one conviction: modern dating in India deserves intentional design, strict 18+ safety, and real conversations without endless noise. Every screen, guardrail, and detail is crafted to protect authenticity.',
  avatarDataUrl: null,
  gallery: [],
  highlights: [
    { label: 'App Store Launch', value: 'v1.0 Live', note: 'Approved & Ready for Distribution on iOS' },
    { label: 'Safety Standard', value: '18+ DPDP', note: 'First-screen consent & 100% RLS privacy' },
    { label: 'Architecture', value: 'Full-Stack', note: 'Expo SDK 58 · Supabase PostGIS · Command Portal' },
  ],
  milestones: [
    {
      date: 'Dec 2026',
      title: 'NearMatch Command Portal & Super Security Agent',
      detail: 'Architected owner-exclusive TOTP command center, live telemetry, and automated push studio.',
    },
    {
      date: 'Dec 2026',
      title: 'Apple App Store Approval (v1.0.0)',
      detail: 'Cleared Apple App Review and shipped NearMatch live to the India App Store.',
    },
    {
      date: 'Nov 2026',
      title: 'Zero-Trust Proximity Engine',
      detail: 'Built coarse ~1 km PostGIS discovery, strict Row-Level Security, and private signed-URL photo storage.',
    },
  ],
};

export default function DirectorPortfolioPage() {
  const [profile, setProfile] = useState<DirectorProfile>(DEFAULT_PROFILE);
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [lightboxImg, setLightboxImg] = useState<{ dataUrl: string; caption: string } | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  // 3D holographic tilt physics for the Director Credential Card
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const rotateX = useSpring(useTransform(mouseY, [-120, 120], [10, -10]), {
    stiffness: 220,
    damping: 22,
  });
  const rotateY = useSpring(useTransform(mouseX, [-160, 160], [-12, 12]), {
    stiffness: 220,
    damping: 22,
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<DirectorProfile>;
        setProfile((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // ignore storage read issues
    }
  }, []);

  function updateProfile(updater: (prev: DirectorProfile) => DirectorProfile) {
    setProfile((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // localStorage quota exceeded on huge images
      }
      return next;
    });
  }

  function compressImageFile(file: File, maxDim: number): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject(new Error('Canvas unavailable'));
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.86));
        };
        img.onerror = () => reject(new Error('Invalid image'));
        img.src = String(reader.result);
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
  }

  async function handleAvatarUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await compressImageFile(file, 720).catch(() => null);
    if (dataUrl) {
      updateProfile((p) => ({ ...p, avatarDataUrl: dataUrl }));
    }
    e.target.value = '';
  }

  async function handleGalleryUpload(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []).slice(0, 6);
    for (const file of files) {
      const dataUrl = await compressImageFile(file, 1080).catch(() => null);
      if (dataUrl) {
        updateProfile((p) => ({
          ...p,
          gallery: [
            {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              dataUrl,
              caption: file.name.replace(/\.[^.]+$/, ''),
            },
            ...p.gallery,
          ].slice(0, 12),
        }));
      }
    }
    e.target.value = '';
  }

  function handleCardMove(e: MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - (rect.left + rect.width / 2));
    mouseY.set(e.clientY - (rect.top + rect.height / 2));
  }

  function handleCardLeave() {
    mouseX.set(0);
    mouseY.set(0);
  }

  async function handleCopyCard() {
    const text = `${profile.fullName} — ${profile.title}, ${profile.company}\n${profile.headline}\nContact: ${profile.email}`;
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <main className="min-h-screen relative overflow-hidden">
      {/* Interactive 60fps cursor-reactive constellation field */}
      <ConstellationCanvas accentHex="#d1674a" />
      {/* Ambient cinematic aurora orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <motion.div
          animate={{ x: [0, 40, -20, 0], y: [0, -30, 20, 0] }}
          transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-32 -left-24 h-[460px] w-[460px] rounded-full bg-[#d1674a]/15 blur-[130px]"
        />
        <motion.div
          animate={{ x: [0, -35, 25, 0], y: [0, 25, -20, 0] }}
          transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-1/3 -right-32 h-[420px] w-[420px] rounded-full bg-sky-500/10 blur-[140px]"
        />
      </div>

      <div className="relative z-10 max-w-6xl mx-auto px-6 py-8 lg:py-12 space-y-12">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/75 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Command Portal
          </Link>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCopyCard}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/80 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-700 transition-colors"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-zinc-400" />
              )}
              {copied ? 'Director Card Copied' : 'Copy Executive Card'}
            </button>

            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                editing
                  ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                  : 'bg-[#d1674a] text-white hover:bg-[#dc7458]'
              }`}
            >
              <Edit3 className="h-3.5 w-3.5" />
              {editing ? 'Done Editing' : 'Customize Profile & Photos'}
            </button>
          </div>
        </header>

        {/* Hero Section + 3D Interactive Holographic Director Pass */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[#d1674a]/40 bg-[#d1674a]/10 px-3.5 py-1.5 text-xs font-mono text-[#f09d86]">
              <Sparkles className="h-3.5 w-3.5" />
              DIRECTOR DOSSIER · {profile.company.toUpperCase()}
            </div>

            {editing ? (
              <div className="space-y-3">
                <input
                  value={profile.fullName}
                  onChange={(e) => updateProfile((p) => ({ ...p, fullName: e.target.value }))}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-3xl font-bold text-white outline-none focus:border-[#d1674a]"
                  placeholder="Full Name"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    value={profile.title}
                    onChange={(e) => updateProfile((p) => ({ ...p, title: e.target.value }))}
                    className="rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-200 outline-none focus:border-[#d1674a]"
                    placeholder="Title (e.g. Founder & Director)"
                  />
                  <input
                    value={profile.location}
                    onChange={(e) => updateProfile((p) => ({ ...p, location: e.target.value }))}
                    className="rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-200 outline-none focus:border-[#d1674a]"
                    placeholder="Location"
                  />
                </div>
                <input
                  value={profile.headline}
                  onChange={(e) => updateProfile((p) => ({ ...p, headline: e.target.value }))}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-200 outline-none focus:border-[#d1674a]"
                  placeholder="Executive Headline"
                />
                <textarea
                  rows={4}
                  value={profile.manifesto}
                  onChange={(e) => updateProfile((p) => ({ ...p, manifesto: e.target.value }))}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-200 outline-none focus:border-[#d1674a]"
                  placeholder="Founder Manifesto / About Me"
                />
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white">
                    {profile.fullName}
                  </h1>
                  <p className="text-lg font-medium text-[#e88c72]">
                    {profile.title} · {profile.company}
                  </p>
                </div>

                <p className="text-xl text-zinc-200 leading-relaxed font-light">
                  {profile.headline}
                </p>

                <p className="text-sm text-zinc-400 leading-relaxed max-w-2xl">
                  {profile.manifesto}
                </p>
              </>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-2 text-xs font-mono text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#d1674a]" />
                {profile.location}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-[#d1674a]" />
                {profile.email}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5 text-emerald-400" />
                nearmatch.in
              </span>
            </div>
          </motion.div>

          {/* 3D Interactive Holographic Director Pass */}
          <div className="lg:col-span-5 flex justify-center" style={{ perspective: 1100 }}>
            <motion.div
              onMouseMove={handleCardMove}
              onMouseLeave={handleCardLeave}
              style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
              className="w-full max-w-sm rounded-3xl border border-white/15 bg-gradient-to-br from-[#191417] via-[#11131a] to-[#0b0d12] p-7 shadow-[0_30px_70px_-20px_rgba(209,103,74,0.35)] relative overflow-hidden"
            >
              <div className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-[#d1674a]/25 blur-3xl" />

              <div className="relative z-10 space-y-6">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-zinc-400">
                    Executive Pass
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-0.5 text-[10px] font-mono text-emerald-300">
                    <ShieldCheck className="h-3 w-3" /> VERIFIED DIRECTOR
                  </span>
                </div>

                {/* Portrait Circle + 1-Click Photo Upload */}
                <div className="flex flex-col items-center gap-4">
                  <div className="relative group">
                    <div className="h-36 w-36 rounded-full p-1 bg-gradient-to-tr from-[#d1674a] via-amber-300/60 to-sky-400/50 shadow-xl">
                      <div className="h-full w-full rounded-full overflow-hidden bg-zinc-900 flex items-center justify-center">
                        {profile.avatarDataUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={profile.avatarDataUrl}
                            alt={profile.fullName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="text-4xl font-bold font-mono text-[#e88c72]">
                            {profile.fullName
                              .split(' ')
                              .map((s) => s[0])
                              .join('')
                              .slice(0, 2)
                              .toUpperCase()}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      className="mt-3 mx-auto flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900/90 px-3 py-1 text-[11px] font-medium text-zinc-200 hover:border-[#d1674a] hover:text-white transition-colors"
                    >
                      <ImagePlus className="h-3.5 w-3.5 text-[#d1674a]" />
                      {profile.avatarDataUrl ? 'Change Portrait' : 'Upload Portrait Photo'}
                    </button>
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                  </div>

                  <div className="text-center">
                    <p className="text-lg font-semibold text-white">{profile.fullName}</p>
                    <p className="text-xs font-mono text-zinc-400 mt-0.5">
                      {profile.title} · {profile.company}
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-white/10 flex items-center justify-between text-[11px] font-mono text-zinc-400">
                  <span>APP ID · 6840116941</span>
                  <span className="text-[#e88c72]">AUTHORITY · L0</span>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Executive Highlights Strip */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {profile.highlights.map((item, i) => (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08, duration: 0.35 }}
              className="eng-card rounded-2xl p-6 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-wider text-zinc-500">
                  {item.label}
                </span>
                <Award className="h-4 w-4 text-[#d1674a]" />
              </div>
              <p className="text-2xl font-bold text-white">{item.value}</p>
              <p className="text-xs text-zinc-400">{item.note}</p>
            </motion.div>
          ))}
        </section>

        {/* Personal Photo Gallery (Add / Zoom / Remove Your Pictures) */}
        <section className="eng-card rounded-3xl p-6 lg:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#d1674a]">
                Visual Showcase
              </p>
              <h2 className="text-xl font-semibold text-white mt-1">
                Director Gallery &amp; Press Photos
              </h2>
            </div>
            <div>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#d1674a] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#dc7458] transition-colors"
              >
                <ImagePlus className="h-4 w-4" />
                Add Pictures to Portfolio
              </button>
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleGalleryUpload}
                className="hidden"
              />
            </div>
          </div>

          {profile.gallery.length === 0 ? (
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="w-full rounded-2xl border border-dashed border-zinc-700/80 bg-zinc-950/50 p-12 text-center hover:border-[#d1674a]/60 transition-colors space-y-3"
            >
              <ImagePlus className="h-8 w-8 text-[#d1674a] mx-auto" />
              <p className="text-sm font-medium text-zinc-200">
                Drop or click here to upload your Director portraits, event shots, or product frames
              </p>
              <p className="text-xs text-zinc-500">
                Automatically optimized for ultra-fast rendering with interactive full-screen zoom.
              </p>
            </button>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {profile.gallery.map((img) => (
                <motion.div
                  key={img.id}
                  layout
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="group relative rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-950 aspect-[4/3]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.dataUrl}
                    alt={img.caption}
                    onClick={() => setLightboxImg(img)}
                    className="h-full w-full object-cover cursor-zoom-in group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-4 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-100 truncate">
                      {img.caption}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateProfile((p) => ({
                          ...p,
                          gallery: p.gallery.filter((g) => g.id !== img.id),
                        }))
                      }
                      className="rounded-lg bg-black/60 p-1.5 text-zinc-300 hover:text-red-400 transition-colors"
                      aria-label="Remove photo"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </section>

        {/* Animated Founder Journey Timeline */}
        <section className="eng-card rounded-3xl p-6 lg:p-8 space-y-6">
          <div>
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#d1674a]">
              Executive Journey
            </p>
            <h2 className="text-xl font-semibold text-white mt-1">NearMatch Milestones</h2>
          </div>

          <div className="relative pl-6 border-l border-zinc-800 space-y-7">
            {profile.milestones.map((m, idx) => (
              <motion.div
                key={`${m.title}-${idx}`}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.1 }}
                className="relative"
              >
                <span className="absolute -left-[29px] top-1.5 h-3 w-3 rounded-full bg-[#d1674a] ring-4 ring-[#d1674a]/20" />
                <p className="text-xs font-mono text-[#e88c72]">{m.date}</p>
                <h3 className="text-base font-semibold text-zinc-100 mt-0.5">{m.title}</h3>
                <p className="text-sm text-zinc-400 mt-1 leading-relaxed">{m.detail}</p>
              </motion.div>
            ))}
          </div>
        </section>
      </div>

      {/* Full-Screen Photo Lightbox */}
      {lightboxImg ? (
        <div
          onClick={() => setLightboxImg(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-6"
        >
          <button
            type="button"
            onClick={() => setLightboxImg(null)}
            className="absolute top-6 right-6 rounded-full bg-zinc-900 border border-zinc-700 p-2.5 text-zinc-200 hover:text-white"
            aria-label="Close preview"
          >
            <X className="h-5 w-5" />
          </button>
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-4xl max-h-[85vh] flex flex-col items-center gap-3"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxImg.dataUrl}
              alt={lightboxImg.caption}
              className="max-h-[78vh] w-auto rounded-2xl border border-zinc-700 shadow-2xl"
            />
            <p className="text-sm text-zinc-300">{lightboxImg.caption}</p>
          </div>
        </div>
      ) : null}
    </main>
  );
}
