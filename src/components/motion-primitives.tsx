'use client';

import { motion } from 'framer-motion';
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';

/**
 * Mouse-reactive glassmorphic engineering card with subtle radial spotlight glow.
 */
export function SpotlightCard({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const [pos, setPos] = useState({ x: 0, y: 0, active: false });

  function handleMove(e: MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top, active: true });
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      onMouseMove={handleMove}
      onMouseLeave={() => setPos((p) => ({ ...p, active: false }))}
      className={`eng-card overflow-hidden ${className}`}
    >
      <div
        className="pointer-events-none absolute -inset-px transition-opacity duration-300"
        style={{
          opacity: pos.active ? 1 : 0,
          background: `radial-gradient(280px circle at ${pos.x}px ${pos.y}px, rgba(209, 103, 74, 0.14), transparent 70%)`,
        }}
      />
      <div className="relative z-10">{children}</div>
    </motion.div>
  );
}

/**
 * Smoothly animates numeric KPI values with tabular precision.
 */
export function AnimatedNumber({
  value,
  prefix = '',
  suffix = '',
}: {
  value: number;
  prefix?: string;
  suffix?: string;
}) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const duration = 650;
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(value * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return (
    <span className="tabular-nums">
      {prefix}
      {display.toLocaleString('en-IN')}
      {suffix}
    </span>
  );
}

/**
 * Live ticking IST mission-control clock + animated telemetry heartbeat SVG.
 */
export function LiveTelemetryStrip() {
  const [clock, setClock] = useState('--:--:-- IST');

  useEffect(() => {
    const update = () => {
      setClock(
        new Date().toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }) + ' IST',
      );
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="inline-flex items-center gap-3 rounded-xl border border-zinc-800/90 bg-zinc-950/80 px-3.5 py-2 text-[11px] font-mono text-zinc-300">
      <span className="relative flex h-2 w-2">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
      </span>
      <svg
        width="56"
        height="16"
        viewBox="0 0 120 32"
        fill="none"
        className="text-[#d1674a]"
        aria-hidden="true"
      >
        <path
          d="M0 16 H22 L32 6 L42 26 L52 10 L62 16 H84 L92 8 L100 24 L108 16 H120"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="telemetry-wave"
        />
      </svg>
      <span className="text-zinc-500">SYS</span>
      <span className="text-zinc-200 tabular-nums">{clock}</span>
    </div>
  );
}

/**
 * Circular animated SVG Security Score gauge ring for the Super Security Agent.
 */
export function SecurityScoreGauge({ score, scanning }: { score: number; scanning: boolean }) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (Math.max(0, Math.min(100, score)) / 100) * circumference;
  const ringColor = score >= 85 ? '#34d399' : score >= 65 ? '#fbbf24' : '#f87171';

  return (
    <div className="relative h-28 w-28 flex items-center justify-center shrink-0">
      {scanning ? (
        <div
          className="absolute inset-0 rounded-full radar-sweep opacity-70"
          style={{
            background:
              'conic-gradient(from 0deg, transparent 0deg, rgba(209,103,74,0.45) 70deg, transparent 90deg)',
          }}
        />
      ) : null}
      <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100" aria-label={`Security score ${score}`}>
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="7"
        />
        <motion.circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke={ringColor}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold font-mono text-zinc-50 tabular-nums">
          {scanning ? '···' : score}
        </span>
        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
          / 100
        </span>
      </div>
    </div>
  );
}
