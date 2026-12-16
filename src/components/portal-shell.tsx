'use client';

import { Growth } from './growth';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  BellRing,
  Bot,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  GitBranch,
  GitCommit,
  History,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';

import {
  AnimatedNumber,
  LiveTelemetryStrip,
  SecurityScoreGauge,
  SpotlightCard,
} from '@/components/motion-primitives';
import { Sales, Builds, Moderation, Reply, Revenue } from './operations';
import { PushStudio } from '@/components/push-studio';
import type { AppConfigState, PortalSnapshot } from '@/lib/portal-data';
import type { SecurityAuditReport } from '@/lib/security-agent';

type NavKey =
  | 'overview'
  | 'subscribers'
  | 'reviews'
  | 'complaints'
  | 'push'
  | 'errors'
  | 'security'
  | 'deploy'
  | 'growth'
  | 'releases';

const NAV_ITEMS: Array<{ key: NavKey; label: string; icon: ReactNode }> = [
  { key: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
  { key: 'growth', label: 'Growth Agent', icon: <Sparkles className="h-4 w-4" /> },
  { key: 'subscribers', label: 'Subscribers & Revenue', icon: <CreditCard className="h-4 w-4" /> },
  { key: 'reviews', label: 'Downloads & Reviews', icon: <Star className="h-4 w-4" /> },
  { key: 'complaints', label: 'Complaints Queue', icon: <ShieldAlert className="h-4 w-4" /> },
  { key: 'push', label: 'Push Campaigns', icon: <BellRing className="h-4 w-4" /> },
  { key: 'errors', label: 'Errors & Warnings', icon: <AlertOctagon className="h-4 w-4" /> },
  { key: 'security', label: 'Super Security Agent', icon: <Bot className="h-4 w-4" /> },
  { key: 'deploy', label: '1-Click Live Updates', icon: <Rocket className="h-4 w-4" /> },
  { key: 'releases', label: 'Past & New History', icon: <History className="h-4 w-4" /> },
];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()) || d.getTime() === 0) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()) || d.getTime() === 0) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount);
}

export function PortalShell({
  ownerEmail,
  snapshot,
}: {
  ownerEmail: string;
  snapshot: PortalSnapshot;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<NavKey>('overview');
  const [refreshing, setRefreshing] = useState(false);

  // Subscriber filter
  const [subFilter, setSubFilter] = useState<'all' | 'active' | 'expired' | 'free'>('all');

  // Complaints actions
  const [busyReportId, setBusyReportId] = useState<string | null>(null);
  const [complaintFeedback, setComplaintFeedback] = useState<string | null>(null);

  // Errors & Warnings filter + actions
  const [eventFilter, setEventFilter] = useState<'all' | 'error' | 'warning' | 'resolved'>('all');
  const [busyEventId, setBusyEventId] = useState<string | null>(null);
  const [eventFeedback, setEventFeedback] = useState<string | null>(null);

  // Super Security Agent live scan state
  const [scanning, setScanning] = useState(false);
  const [liveAudit, setLiveAudit] = useState<SecurityAuditReport | null>(
    snapshot.securityAudits[0] ?? null,
  );
  const [auditError, setAuditError] = useState<string | null>(null);

  // 1-Click Live Config form
  const [draftConfig, setDraftConfig] = useState<AppConfigState>(snapshot.appConfig);
  const [changeSummary, setChangeSummary] = useState('');
  const [deployBusy, setDeployBusy] = useState(false);
  const [deployStatus, setDeployStatus] = useState<{ ok: boolean; message: string } | null>(null);

  const filteredSubscribers = useMemo(() => {
    if (subFilter === 'all') return snapshot.subscribers;
    return snapshot.subscribers.filter((s) => s.status === subFilter);
  }, [snapshot.subscribers, subFilter]);

  const filteredEvents = useMemo(() => {
    if (eventFilter === 'all') return snapshot.systemEvents.filter((e) => !e.resolved);
    if (eventFilter === 'resolved') return snapshot.systemEvents.filter((e) => e.resolved);
    return snapshot.systemEvents.filter((e) => !e.resolved && e.severity === eventFilter);
  }, [snapshot.systemEvents, eventFilter]);

  const latestCommit = snapshot.releases.commits[0] ?? null;
  const openAlertsTotal = snapshot.kpis.openErrors + snapshot.kpis.openWarnings;

  useEffect(() => {
    const timer = setInterval(() => {
      if (
        document.visibilityState === 'visible' &&
        ['overview', 'errors', 'subscribers', 'reviews'].includes(activeTab)
      )
        router.refresh();
    }, 180000);
    return () => clearInterval(timer);
  }, [activeTab, router]);

  async function handleRefresh() {
    setRefreshing(true);
    router.refresh();
    setTimeout(() => setRefreshing(false), 450);
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
    router.refresh();
  }

  async function handleComplaintAction(
    reportId: string,
    action: 'claim' | 'actioned' | 'dismissed',
  ) {
    setBusyReportId(reportId);
    setComplaintFeedback(null);
    const res = await fetch('/api/complaints', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reportId, action }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    setBusyReportId(null);
    if (!res.ok) {
      setComplaintFeedback(data.error || 'Could not update complaint.');
      return;
    }
    setComplaintFeedback(`Report marked as "${action}". Refreshing queue…`);
    router.refresh();
  }

  async function handleResolveEvent(eventId: string) {
    setBusyEventId(eventId);
    setEventFeedback(null);
    const res = await fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'resolve', eventId }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    setBusyEventId(null);
    if (!res.ok) {
      setEventFeedback(data.error || 'Could not resolve event.');
      return;
    }
    setEventFeedback('Incident resolved.');
    router.refresh();
  }

  async function handleRunSecurityAudit() {
    setScanning(true);
    setAuditError(null);
    try {
      const res = await fetch('/api/security-audit', { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        report?: SecurityAuditReport;
        error?: string;
      };
      if (!res.ok || !data.report) {
        setAuditError(data.error || 'Security audit failed to execute.');
      } else {
        setLiveAudit(data.report);
        router.refresh();
      }
    } catch {
      setAuditError('Network error while running Super Security Agent.');
    } finally {
      setScanning(false);
    }
  }

  async function handlePublishConfig(e: FormEvent) {
    e.preventDefault();
    setDeployBusy(true);
    setDeployStatus(null);
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...draftConfig,
        changeSummary,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    setDeployBusy(false);
    if (!res.ok) {
      setDeployStatus({ ok: false, message: data.error || 'Failed to publish live config.' });
      return;
    }
    setDraftConfig((c) => ({
      ...c,
      updatedAt: (data as { config: { updated_at: string } }).config.updated_at,
    }));
    setChangeSummary('');
    setDeployStatus({
      ok: true,
      message: 'Published live to Supabase app_config and logged to your Release History.',
    });
    router.refresh();
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Left Engineering Rail */}
      <aside className="lg:w-72 lg:shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-800/80 bg-[#0b0b0e]/90 backdrop-blur-xl p-6 flex flex-col justify-between gap-8">
        <div className="space-y-8">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#d1674a]/15 border border-[#d1674a]/40 flex items-center justify-center font-mono text-sm font-bold text-[#d1674a]">
              NM
            </div>
            <div>
              <div className="text-sm font-semibold text-zinc-100 tracking-tight">
                NearMatch Admin
              </div>
              <div className="text-[11px] font-mono text-zinc-500">Command Portal · v0.2</div>
            </div>
          </div>

          <nav className="space-y-1.5" aria-label="Portal navigation">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`relative w-full flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'text-zinc-50'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/60'
                  }`}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="nav-active-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-zinc-800/80 border border-zinc-700/70"
                    />
                  ) : null}
                  <span className="relative z-10 flex items-center gap-3">
                    <span className={isActive ? 'text-[#d1674a]' : 'text-zinc-500'}>
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </span>
                  {item.key === 'complaints' && snapshot.kpis.openComplaints > 0 ? (
                    <span className="relative z-10 rounded-full bg-[#d1674a]/20 border border-[#d1674a]/40 px-2 py-0.5 text-[11px] font-mono text-[#e88c72] tabular-nums">
                      {snapshot.kpis.openComplaints}
                    </span>
                  ) : null}
                  {item.key === 'errors' && openAlertsTotal > 0 ? (
                    <span
                      className={`relative z-10 rounded-full px-2 py-0.5 text-[11px] font-mono tabular-nums ${
                        snapshot.kpis.openErrors > 0
                          ? 'bg-red-500/20 border border-red-500/40 text-red-300'
                          : 'bg-amber-500/20 border border-amber-500/40 text-amber-300'
                      }`}
                    >
                      {openAlertsTotal}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Owner Session Footer */}
        <div className="space-y-3 pt-6 border-t border-zinc-800/80">
          <Link
            href="/director"
            className="w-full flex items-center justify-between gap-2 rounded-xl border border-[#d1674a]/40 bg-[#d1674a]/10 px-3.5 py-2.5 text-xs font-semibold text-[#f3a893] hover:bg-[#d1674a]/20 hover:text-white transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-[#d1674a]" />
              Director Portfolio
            </span>
            <ExternalLink className="h-3 w-3 opacity-80" />
          </Link>

          <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Live Telemetry
              </span>
              <span>ap-south-1</span>
            </div>
            <p className="text-xs font-mono text-zinc-300 truncate">{ownerEmail}</p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3.5 py-2.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800/80 hover:text-white transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Spacious Workspace */}
      <div className="flex-1 min-w-0 p-6 lg:p-10 max-w-7xl mx-auto w-full space-y-8">
        {/* Top Context Bar */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-zinc-800/70">
          <div>
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#d1674a]">
              {NAV_ITEMS.find((n) => n.key === activeTab)?.label}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-50 mt-1">
              NearMatch Production Control
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <LiveTelemetryStrip />
            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/80 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-700 hover:bg-zinc-800 transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh live data
            </button>
          </div>
        </header>

        <AnimatePresence mode="wait">
          <motion.section
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="space-y-8"
          >
            {snapshot.systemEvents.some((e) => e.id.startsWith('read-')) && (
              <p role="alert" className="text-amber-300">
                Some database queries failed. Counts may be incomplete. Check Errors &amp; Warnings.
              </p>
            )}
            {activeTab === 'growth' && <Growth key={snapshot.generatedAt} />}
            {activeTab === 'overview' ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                  <KpiCard
                    label="Registered Profiles"
                    value={String(snapshot.kpis.totalUsers)}
                    sub={`${snapshot.kpis.discoverableUsers} discoverable · ${snapshot.kpis.totalMatches} matches`}
                    icon={<Users className="h-4 w-4 text-[#d1674a]" />}
                  />
                  <KpiCard
                    label="Active Subscribers"
                    value={String(snapshot.kpis.activeSubscribers)}
                    sub={`+${snapshot.kpis.newSubscribers30d} new · -${snapshot.kpis.churnedSubscribers30d} left (30d)`}
                    icon={<CreditCard className="h-4 w-4 text-emerald-400" />}
                  />
                  <KpiCard
                    label="Subscription Revenue"
                    value={formatInr(snapshot.kpis.revenueInrTotal)}
                    sub={
                      snapshot.integrations.subscriptionEventsTableReady
                        ? 'Tracked via subscription_events'
                        : 'Apply 0017 SQL + StoreKit IAP'
                    }
                    icon={<Activity className="h-4 w-4 text-sky-400" />}
                  />
                  <KpiCard
                    label="Alerts & Complaints"
                    value={`${snapshot.kpis.openErrors}E · ${snapshot.kpis.openWarnings}W`}
                    sub={`${snapshot.kpis.openComplaints} open safety complaints`}
                    icon={<AlertOctagon className="h-4 w-4 text-amber-400" />}
                  />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 eng-card rounded-2xl p-6 space-y-5">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-sm font-semibold text-zinc-100">
                          Last Shipped App Update
                        </h2>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          Live head commit from {snapshot.releases.repo}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('releases')}
                        className="text-xs font-mono text-[#d1674a] hover:underline"
                      >
                        Full history →
                      </button>
                    </div>

                    {latestCommit ? (
                      <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-4">
                          <span className="inline-flex items-center gap-2 font-mono text-xs text-[#e88c72]">
                            <GitCommit className="h-3.5 w-3.5" />
                            {latestCommit.shortSha}
                          </span>
                          <span className="text-xs font-mono text-zinc-500">
                            {formatDateTime(latestCommit.date)}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-zinc-100">{latestCommit.message}</p>
                        <div className="flex items-center justify-between text-xs text-zinc-500 pt-1">
                          <span>Author: {latestCommit.author}</span>
                          <a
                            href={latestCommit.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-zinc-300 hover:text-white"
                          >
                            View on GitHub <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 text-xs text-zinc-400">
                        {snapshot.releases.error ||
                          'Connect GITHUB_TOKEN to stream private repo commits.'}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                      <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/50 p-4 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                            Super Security Agent
                          </p>
                          <p className="text-xl font-semibold text-zinc-100 mt-1 tabular-nums">
                            {liveAudit ? `${liveAudit.score}/100` : 'Ready to Scan'}
                          </p>
                          <p className="text-xs text-zinc-500 mt-1">
                            {liveAudit
                              ? `${liveAudit.passedCount} pass · ${liveAudit.warningCount} warn · ${liveAudit.criticalCount} critical`
                              : 'Inspects portal, RLS, storage, edge & OTA'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('security')}
                          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 shrink-0"
                        >
                          Open Agent
                        </button>
                      </div>

                      <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/50 p-4">
                        <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                          Live Remote Config
                        </p>
                        <p className="text-sm font-semibold text-zinc-100 mt-1.5">
                          Daily like cap: {snapshot.appConfig.dailyLikeCap} · Min v
                          {snapshot.appConfig.minSupportedVersion}
                        </p>
                        <p className="text-xs text-zinc-500 mt-1">
                          {snapshot.integrations.appConfigTableReady
                            ? `Updated ${formatDateTime(snapshot.appConfig.updatedAt)}`
                            : 'Run supabase/0017_admin_portal_tables.sql to enable 1-click publish'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="eng-card rounded-2xl p-6 space-y-4">
                    <h2 className="text-sm font-semibold text-zinc-100">Connected Services</h2>
                    <div className="space-y-3">
                      <StatusRow
                        name="Supabase Admin (service_role)"
                        ready={snapshot.integrations.supabaseAdmin}
                        detail={
                          snapshot.integrations.supabaseAdmin
                            ? 'Connected live'
                            : 'Add key in .env.local'
                        }
                      />
                      <StatusRow
                        name="Moderation Queue (0015)"
                        ready={snapshot.integrations.supabaseAdmin}
                        detail="public.reports RPC active"
                      />
                      <StatusRow
                        name="Portal Tables & Security RPC (0017)"
                        ready={
                          snapshot.integrations.appConfigTableReady &&
                          snapshot.integrations.securityAuditsTableReady
                        }
                        detail={
                          snapshot.integrations.appConfigTableReady
                            ? 'Ready to publish & log'
                            : 'Pending 0017 SQL'
                        }
                      />
                      <StatusRow
                        name="GitHub Release Feed"
                        ready={snapshot.integrations.githubApi}
                        detail={
                          snapshot.integrations.githubApi
                            ? snapshot.releases.repo
                            : 'Add GITHUB_TOKEN'
                        }
                      />
                      <StatusRow
                        name="App Store Connect API"
                        ready={snapshot.integrations.appStoreApi}
                        detail={
                          snapshot.integrations.appStoreApi
                            ? 'App ID 6840116941'
                            : 'Phase 2 (.p8 key)'
                        }
                      />
                    </div>
                  </div>
                </div>
              </>
            ) : null}

            {activeTab === 'subscribers' ? (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  <KpiCard
                    label="Active Subscribers"
                    value={String(snapshot.kpis.activeSubscribers)}
                    sub="Currently entitled to Premium"
                  />
                  <KpiCard
                    label="Newly Added (30d)"
                    value={String(snapshot.kpis.newSubscribers30d)}
                    sub="Unique members who started a plan"
                  />
                  <KpiCard
                    label="Left / Churned (30d)"
                    value={String(snapshot.kpis.churnedSubscribers30d)}
                    sub="Cancelled or expired"
                  />
                  <KpiCard
                    label="Revenue Collected"
                    value={formatInr(snapshot.kpis.revenueInrTotal)}
                    sub="Net INR from subscription events"
                  />
                </div>

                <Revenue days={snapshot.revenueDays} />
                <div className="eng-card rounded-2xl p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                      <h2 className="text-base font-semibold text-zinc-100">Subscriber Ledger</h2>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        Recorded start, expiry, store and net INR sales per active profile
                      </p>
                    </div>
                    <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-950/80 p-1 gap-1">
                      {(['all', 'active', 'expired', 'free'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setSubFilter(f)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                            subFilter === f
                              ? 'bg-zinc-800 text-white'
                              : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredSubscribers.length === 0 ? (
                    <EmptyPanel
                      title="No subscriber records in this view yet"
                      description="Once Premium products are live in App Store Connect group 22678445 and synced via RevenueCat / StoreKit webhooks, every subscriber's start date, expiry date, and INR revenue appears here automatically."
                    />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-zinc-800 text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                            <th className="py-3 pr-4">Member</th>
                            <th className="py-3 pr-4">Status</th>
                            <th className="py-3 pr-4">Store</th>
                            <th className="py-3 pr-4">Started</th>
                            <th className="py-3 pr-4">Active Until</th>
                            <th className="py-3 text-right">Revenue</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/60">
                          {filteredSubscribers.map((sub) => (
                            <tr key={sub.userId} className="hover:bg-zinc-900/40 transition-colors">
                              <td className="py-3.5 pr-4">
                                <div className="font-medium text-zinc-100">{sub.name}</div>
                                <div className="text-[11px] font-mono text-zinc-500">
                                  {sub.userId.slice(0, 12)}…
                                </div>
                              </td>
                              <td className="py-3.5 pr-4">
                                <span
                                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-mono capitalize ${
                                    sub.status === 'active'
                                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                      : sub.status === 'expired'
                                        ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                        : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                                  }`}
                                >
                                  {sub.status}
                                </span>
                              </td>
                              <td className="py-3.5 pr-4 font-mono text-xs text-zinc-300">
                                {sub.store ?? '—'}
                              </td>
                              <td className="py-3.5 pr-4 font-mono text-xs text-zinc-300 tabular-nums">
                                {formatDate(sub.startedAt)}
                              </td>
                              <td className="py-3.5 pr-4 font-mono text-xs text-zinc-300 tabular-nums">
                                {formatDate(sub.expiresAt)}
                              </td>
                              <td className="py-3.5 text-right font-mono text-xs text-zinc-100 tabular-nums">
                                {formatInr(sub.revenueInr)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {activeTab === 'reviews' ? (
              <div className="space-y-6">
                {snapshot.appStore.downloads && (
                  <section className="eng-card rounded-2xl p-6 space-y-3">
                    <h2 className="text-base font-semibold text-zinc-100">App Store downloads</h2>
                    {'error' in snapshot.appStore.downloads ? (
                      <p className="text-sm text-amber-300">{snapshot.appStore.downloads.error}</p>
                    ) : (
                      <>
                        <p className="text-4xl font-semibold text-zinc-50 tabular-nums">
                          {snapshot.appStore.downloads.first + snapshot.appStore.downloads.repeat}
                        </p>
                        <p className="text-sm text-zinc-300">
                          First-time downloads {snapshot.appStore.downloads.first} · Redownloads{' '}
                          {snapshot.appStore.downloads.repeat}
                        </p>
                        <p className="text-xs text-zinc-400">
                          Latest available daily report · {snapshot.appStore.downloads.date}{' '}
                          (MM/DD/YYYY) · Apple Sales and Trends
                        </p>
                      </>
                    )}
                  </section>
                )}
                <Sales key={snapshot.generatedAt} />
                {!snapshot.appStore.configured ? (
                  <div className="eng-card rounded-2xl p-7 space-y-4">
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                      <div className="space-y-2">
                        <h2 className="text-base font-semibold text-zinc-100">
                          Connect App Store Connect API for Live Downloads, Ratings &amp; Reviews
                        </h2>
                        <p className="text-sm text-zinc-400 leading-relaxed max-w-2xl">
                          This portal includes a native ES256 App Store Connect client targeting App
                          ID <code className="font-mono text-zinc-200">6840116941</code>. Add your
                          Issuer ID, Key ID, and base64-encoded{' '}
                          <code className="font-mono text-zinc-200">.p8</code> key in{' '}
                          <code className="font-mono text-zinc-200">.env.local</code> to stream real
                          ratings, customer reviews, and download metrics with zero mock data.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="eng-card rounded-2xl p-6 space-y-4">
                    <p className="text-xs font-mono uppercase tracking-wider text-zinc-500">
                      Average Rating
                    </p>
                    <div className="text-4xl font-semibold text-zinc-50 tabular-nums">
                      {snapshot.appStore.averageRating ?? '—'}
                      <span className="text-lg text-[#d1674a] ml-1.5">★</span>
                    </div>
                    <p className="text-xs text-zinc-400">
                      {snapshot.appStore.error
                        ? 'Reviews unavailable'
                        : `Latest App Store reviews (${snapshot.appStore.totalReviews} of up to 50)`}
                    </p>
                    <div className="space-y-2 pt-2">
                      {[5, 4, 3, 2, 1].map((star) => {
                        const count = snapshot.appStore.distribution[star] ?? 0;
                        const pct =
                          snapshot.appStore.totalReviews > 0
                            ? Math.round((count / snapshot.appStore.totalReviews) * 100)
                            : 0;
                        return (
                          <div key={star} className="flex items-center gap-3 text-xs font-mono">
                            <span className="w-6 text-zinc-400">{star}★</span>
                            <div className="flex-1 h-2 rounded-full bg-zinc-900 overflow-hidden">
                              <div
                                className="h-full bg-[#d1674a] rounded-full transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="w-8 text-right text-zinc-500 tabular-nums">
                              {count}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="md:col-span-2 eng-card rounded-2xl p-6 space-y-4">
                    <h2 className="text-base font-semibold text-zinc-100">Customer Reviews</h2>
                    {snapshot.appStore.error ? (
                      <p className="text-xs text-red-300">{snapshot.appStore.error}</p>
                    ) : null}
                    {snapshot.appStore.reviews.length === 0 ? (
                      <EmptyPanel
                        title={
                          snapshot.appStore.error
                            ? 'Reviews unavailable'
                            : 'No customer reviews yet'
                        }
                        description="Refresh this page to check for new App Store reviews."
                      />
                    ) : (
                      <div className="space-y-4">
                        {snapshot.appStore.reviews.map((rev) => (
                          <div
                            key={rev.id}
                            className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-sm font-semibold text-zinc-100">
                                {rev.title || 'App Store Review'}
                              </span>
                              <span className="text-xs font-mono text-[#e88c72]">
                                {'★'.repeat(rev.rating)}
                              </span>
                            </div>
                            <p className="text-sm text-zinc-300 leading-relaxed">{rev.body}</p>
                            <Reply id={rev.id} />
                            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500">
                              <span>
                                {rev.reviewerNickname} · {rev.territory}
                              </span>
                              <span>{formatDate(rev.createdDate)}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : null}

            {activeTab === 'complaints' && <Moderation members={snapshot.subscribers} />}
            {activeTab === 'complaints' ? (
              <div className="eng-card rounded-2xl p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-zinc-100">
                      Safety Reports &amp; User Complaints
                    </h2>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Live oldest-first moderation queue powered by Supabase migration 0015
                    </p>
                  </div>
                  <span className="text-xs font-mono text-zinc-400 tabular-nums">
                    {snapshot.complaints.length} open
                  </span>
                </div>

                {complaintFeedback ? (
                  <div className="rounded-xl border border-zinc-700 bg-zinc-900/90 px-4 py-3 text-xs text-zinc-200">
                    {complaintFeedback}
                  </div>
                ) : null}

                {snapshot.complaints.length === 0 ? (
                  <EmptyPanel
                    title="Zero open complaints"
                    description="All user safety reports from profiles and conversations appear here oldest-first so nothing gets missed."
                  />
                ) : (
                  <div className="space-y-4">
                    {snapshot.complaints.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-[#d1674a]/15 border border-[#d1674a]/35 px-2.5 py-0.5 text-[11px] font-mono text-[#e88c72] uppercase">
                              {c.status}
                            </span>
                            <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-[11px] font-mono text-zinc-300">
                              {c.context}
                            </span>
                            <span className="text-xs font-mono text-zinc-500">
                              Reported {c.reportedTimes}× total ·{' '}
                              {c.reportedIsVisible ? 'Currently visible' : 'Hidden'}
                            </span>
                          </div>
                          <p className="text-sm font-medium text-zinc-100">{c.reason}</p>
                          <p className="text-xs text-zinc-400">
                            Reporter: <span className="text-zinc-200">{c.reporterName}</span> →
                            Reported: <span className="text-zinc-200">{c.reportedName}</span> ·{' '}
                            {formatDateTime(c.createdAt)}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {c.status === 'open' ? (
                            <button
                              type="button"
                              disabled={busyReportId === c.id}
                              onClick={() => handleComplaintAction(c.id, 'claim')}
                              className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
                            >
                              Claim
                            </button>
                          ) : null}
                          <button
                            type="button"
                            disabled={busyReportId === c.id}
                            onClick={() => handleComplaintAction(c.id, 'actioned')}
                            className="rounded-lg bg-[#d1674a] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#dc7458] disabled:opacity-50"
                          >
                            Mark Actioned
                          </button>
                          <button
                            type="button"
                            disabled={busyReportId === c.id}
                            onClick={() => handleComplaintAction(c.id, 'dismissed')}
                            className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200 disabled:opacity-50"
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : null}

            {activeTab === 'push' ? (
              <PushStudio
                ready={snapshot.integrations.pushCampaignsTableReady}
                authorized={snapshot.integrations.pushAuthorized}
                campaigns={snapshot.pushCampaigns}
                templates={snapshot.pushTemplates}
                deliveries={snapshot.pushDeliveries}
              />
            ) : null}

            {activeTab === 'errors' ? (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                  <KpiCard
                    label="Active Errors"
                    value={String(snapshot.kpis.openErrors)}
                    sub="Critical runtime or config failures"
                    icon={<AlertOctagon className="h-4 w-4 text-red-400" />}
                  />
                  <KpiCard
                    label="Active Warnings"
                    value={String(snapshot.kpis.openWarnings)}
                    sub="Pending setup, limits, or advisories"
                    icon={<AlertTriangle className="h-4 w-4 text-amber-400" />}
                  />
                  <KpiCard
                    label="Telemetry Store"
                    value={snapshot.integrations.systemEventsTableReady ? 'Active' : 'Pending 0017'}
                    sub="Supabase public.system_events log"
                    icon={<Activity className="h-4 w-4 text-emerald-400" />}
                  />
                </div>

                <div className="eng-card rounded-2xl p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                      <h2 className="text-base font-semibold text-zinc-100">
                        Errors &amp; Warnings Console
                      </h2>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        Combines live auto-detected infrastructure issues with persisted mobile
                        &amp; backend events
                      </p>
                    </div>
                    <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-950/80 p-1 gap-1">
                      {(['all', 'error', 'warning', 'resolved'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setEventFilter(f)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                            eventFilter === f
                              ? 'bg-zinc-800 text-white'
                              : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>

                  {eventFeedback ? (
                    <div className="rounded-xl border border-zinc-700 bg-zinc-900/90 px-4 py-3 text-xs text-zinc-200">
                      {eventFeedback}
                    </div>
                  ) : null}

                  {filteredEvents.length === 0 ? (
                    <EmptyPanel
                      title="All clear — zero matching errors or warnings"
                      description="Runtime errors, config warnings, and backend incidents will surface here automatically."
                    />
                  ) : (
                    <div className="space-y-3.5">
                      {filteredEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className={`rounded-xl border p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 ${
                            ev.severity === 'error'
                              ? 'border-red-500/30 bg-red-500/[0.06]'
                              : ev.severity === 'warning'
                                ? 'border-amber-500/30 bg-amber-500/[0.06]'
                                : 'border-zinc-800 bg-zinc-950/60'
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-mono uppercase ${
                                  ev.severity === 'error'
                                    ? 'bg-red-500/20 text-red-300 border border-red-500/35'
                                    : ev.severity === 'warning'
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                                      : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
                                }`}
                              >
                                {ev.severity}
                              </span>
                              <span className="rounded-full bg-zinc-900 border border-zinc-800 px-2.5 py-0.5 text-[11px] font-mono text-zinc-400">
                                {ev.source}
                              </span>
                              {ev.liveDetected ? (
                                <span className="text-[11px] font-mono text-zinc-500">
                                  Live probe
                                </span>
                              ) : null}
                              <span className="text-[11px] font-mono text-zinc-500">
                                {formatDateTime(ev.createdAt)}
                              </span>
                            </div>
                            <p className="text-sm font-semibold text-zinc-100">{ev.title}</p>
                            {ev.details ? (
                              <p className="text-xs text-zinc-300 leading-relaxed max-w-3xl">
                                {ev.details}
                              </p>
                            ) : null}
                          </div>

                          {!ev.liveDetected && !ev.resolved ? (
                            <button
                              type="button"
                              disabled={busyEventId === ev.id}
                              onClick={() => handleResolveEvent(ev.id)}
                              className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 shrink-0 disabled:opacity-50"
                            >
                              Resolve
                            </button>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {activeTab === 'security' ? (
              <div className="space-y-6">
                {/* Super Security Agent Command Banner */}
                <SpotlightCard className="rounded-2xl p-6 lg:p-7">
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                    <div className="flex items-center gap-5">
                      <SecurityScoreGauge
                        score={liveAudit ? liveAudit.score : 100}
                        scanning={scanning}
                      />
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h2 className="text-lg font-semibold text-zinc-50">
                            NearMatch Super Security Agent
                          </h2>
                          <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-mono text-emerald-300">
                            {scanning ? 'SCANNING…' : 'LIVE AUDITOR'}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 max-w-xl leading-relaxed">
                          Audits Portal Owner Auth, Browser Secret Isolation, Live Postgres
                          Row-Level Security &amp; Function Grants, Private Storage Buckets, Edge
                          Function 401/Signature Enforcement, and Production Expo OTA Endpoints in
                          one pass.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={scanning}
                      onClick={handleRunSecurityAudit}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#d1674a] px-5 py-3 text-sm font-semibold text-white hover:bg-[#dc7458] disabled:opacity-60 transition-colors shrink-0"
                    >
                      <Bot className={`h-4 w-4 ${scanning ? 'animate-spin' : ''}`} />
                      {scanning ? 'Running live security checks…' : 'Run Full Security Audit'}
                    </button>
                  </div>
                </SpotlightCard>

                {auditError ? (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
                    {auditError}
                  </div>
                ) : null}

                {liveAudit ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                      <KpiCard
                        label="Security Score"
                        value={`${liveAudit.score}/100`}
                        sub={`Last scan ${formatDateTime(liveAudit.runAt)}`}
                        icon={
                          <ShieldCheck
                            className={`h-4 w-4 ${
                              liveAudit.score >= 85
                                ? 'text-emerald-400'
                                : liveAudit.score >= 65
                                  ? 'text-amber-400'
                                  : 'text-red-400'
                            }`}
                          />
                        }
                      />
                      <KpiCard
                        label="Checks Passed"
                        value={String(liveAudit.passedCount)}
                        sub="Verified clean on live endpoints"
                        icon={<CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                      />
                      <KpiCard
                        label="Warnings"
                        value={String(liveAudit.warningCount)}
                        sub="Hardening or setup recommendations"
                        icon={<AlertTriangle className="h-4 w-4 text-amber-400" />}
                      />
                      <KpiCard
                        label="Critical Findings"
                        value={String(liveAudit.criticalCount)}
                        sub={
                          liveAudit.criticalCount === 0
                            ? 'Zero critical exposures found'
                            : 'Immediate remediation required'
                        }
                        icon={<AlertOctagon className="h-4 w-4 text-red-400" />}
                      />
                    </div>

                    <div className="eng-card rounded-2xl p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-base font-semibold text-zinc-100">
                          Detailed Security Findings ({liveAudit.checks.length} live probes)
                        </h3>
                        <span className="text-xs font-mono text-zinc-500">
                          {liveAudit.persisted
                            ? 'Saved to security_audits'
                            : 'Live run (apply 0017 SQL to save history)'}
                        </span>
                      </div>

                      <div className="space-y-3">
                        {liveAudit.checks.map((chk) => (
                          <div
                            key={chk.id}
                            className={`rounded-xl border p-4 space-y-2 ${
                              chk.status === 'critical'
                                ? 'border-red-500/35 bg-red-500/[0.07]'
                                : chk.status === 'warning'
                                  ? 'border-amber-500/30 bg-amber-500/[0.06]'
                                  : 'border-zinc-800/80 bg-zinc-950/60'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono uppercase ${
                                    chk.status === 'pass'
                                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                      : chk.status === 'warning'
                                        ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                        : 'bg-red-500/20 text-red-300 border border-red-500/35'
                                  }`}
                                >
                                  {chk.status}
                                </span>
                                <span className="text-sm font-semibold text-zinc-100">
                                  {chk.title}
                                </span>
                              </div>
                              <span className="text-[11px] font-mono text-zinc-500">
                                {chk.category}
                              </span>
                            </div>
                            <p className="text-xs font-mono text-zinc-300">{chk.evidence}</p>
                            {chk.remediation ? (
                              <p className="text-xs text-amber-200/90 pt-1">
                                Fix: {chk.remediation}
                              </p>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <EmptyPanel
                    title="No security audit run yet"
                    description='Click "Run Full Security Audit" above to let the Super Security Agent probe your portal auth, secret hygiene, Supabase RLS & storage, Edge Functions, and live OTA endpoint right now.'
                  />
                )}
              </div>
            ) : null}

            {activeTab === 'deploy' ? (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <form
                  onSubmit={handlePublishConfig}
                  className="lg:col-span-2 eng-card rounded-2xl p-6 space-y-5"
                >
                  <div>
                    <h2 className="text-base font-semibold text-zinc-100">
                      1-Click Live App Config Publisher
                    </h2>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Type live copy, banner announcements, or daily limits and publish straight to
                      Supabase <code className="font-mono text-zinc-300">app_config</code>. Every
                      publish is recorded in your change history automatically.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field label="Welcome Headline">
                      <input
                        value={draftConfig.welcomeHeadline}
                        onChange={(e) =>
                          setDraftConfig((c) => ({ ...c, welcomeHeadline: e.target.value }))
                        }
                        className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-[#d1674a]"
                      />
                    </Field>
                    <Field label="Daily Free Like Cap">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={draftConfig.dailyLikeCap}
                        onChange={(e) =>
                          setDraftConfig((c) => ({
                            ...c,
                            dailyLikeCap: Number(e.target.value) || 6,
                          }))
                        }
                        className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm font-mono text-zinc-100 outline-none focus:border-[#d1674a]"
                      />
                    </Field>
                  </div>

                  <Field label="Welcome Tagline">
                    <input
                      value={draftConfig.welcomeTagline}
                      onChange={(e) =>
                        setDraftConfig((c) => ({ ...c, welcomeTagline: e.target.value }))
                      }
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-[#d1674a]"
                    />
                  </Field>

                  <Field label="Live In-App Announcement Banner">
                    <textarea
                      rows={2}
                      value={draftConfig.announcementBanner}
                      onChange={(e) =>
                        setDraftConfig((c) => ({ ...c, announcementBanner: e.target.value }))
                      }
                      placeholder="e.g., Welcome to NearMatch 1.1 — Bengaluru matches are now live!"
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-[#d1674a]"
                    />
                  </Field>

                  <div className="flex flex-wrap items-center gap-6 pt-1">
                    <label className="inline-flex items-center gap-2.5 text-sm text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draftConfig.announcementActive}
                        onChange={(e) =>
                          setDraftConfig((c) => ({ ...c, announcementActive: e.target.checked }))
                        }
                        className="accent-[#d1674a] h-4 w-4"
                      />
                      Show announcement banner
                    </label>
                    <label className="inline-flex items-center gap-2.5 text-sm text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draftConfig.maintenanceMode}
                        onChange={(e) =>
                          setDraftConfig((c) => ({ ...c, maintenanceMode: e.target.checked }))
                        }
                        className="accent-[#d1674a] h-4 w-4"
                      />
                      Maintenance notice mode
                    </label>
                  </div>

                  <Field label="Change Note (Required — Saved to Past & New Release History)">
                    <input
                      value={changeSummary}
                      onChange={(e) => setChangeSummary(e.target.value)}
                      placeholder="Describe what you changed in this update..."
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-[#d1674a]"
                    />
                  </Field>

                  {deployStatus ? (
                    <div
                      className={`rounded-xl border px-4 py-3 text-xs flex items-center gap-2 ${
                        deployStatus.ok
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                          : 'border-red-500/30 bg-red-500/10 text-red-200'
                      }`}
                    >
                      {deployStatus.ok ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                      )}
                      <span>{deployStatus.message}</span>
                    </div>
                  ) : null}

                  <button
                    type="submit"
                    disabled={deployBusy}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#d1674a] px-5 py-3 text-sm font-semibold text-white hover:bg-[#dc7458] disabled:opacity-50 transition-colors"
                  >
                    <Rocket className="h-4 w-4" />
                    {deployBusy ? 'Publishing live…' : 'Publish Live in 1 Click'}
                  </button>
                </form>

                <div className="eng-card rounded-2xl p-6 space-y-5">
                  <h3 className="text-sm font-semibold text-zinc-100">Live App Preview</h3>
                  <div className="rounded-2xl border border-zinc-800 bg-[#1a120f] p-5 space-y-4">
                    {draftConfig.announcementActive && draftConfig.announcementBanner ? (
                      <div className="rounded-lg bg-[#d1674a]/20 border border-[#d1674a]/40 px-3 py-2 text-xs text-[#f8c4b5]">
                        {draftConfig.announcementBanner}
                      </div>
                    ) : null}
                    <div className="pt-4 text-center space-y-1.5">
                      <p className="text-xl font-semibold text-zinc-50">
                        {draftConfig.welcomeHeadline || 'NearMatch'}
                      </p>
                      <p className="text-xs text-zinc-300 leading-relaxed">
                        {draftConfig.welcomeTagline}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-zinc-800/80 flex items-center justify-between text-[11px] font-mono text-zinc-400">
                      <span>Free cap: {draftConfig.dailyLikeCap}/day</span>
                      <span>Min v{draftConfig.minSupportedVersion}</span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4 text-xs text-zinc-400 space-y-2 leading-relaxed">
                    <p className="font-medium text-zinc-200">How updates reach users:</p>
                    <p>
                      <strong className="text-zinc-200">1-Click Config:</strong> Instant (~1s) via
                      Supabase <code className="font-mono">app_config</code>.
                    </p>
                    <p>
                      <strong className="text-zinc-200">JS / UI Code:</strong> Over-the-Air via EAS
                      Update.
                    </p>
                    <p>
                      <strong className="text-zinc-200">Native (Icon / Name / SDK):</strong> New App
                      Store build.
                    </p>
                  </div>
                </div>
              </div>
            ) : null}

            {activeTab === 'releases' && <Builds />}
            {activeTab === 'releases' ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="eng-card rounded-2xl p-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-zinc-100">
                        App Code &amp; Release History
                      </h2>
                      <p className="text-xs font-mono text-zinc-500 mt-0.5">
                        {snapshot.releases.repo}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
                      <GitBranch className="h-3.5 w-3.5 text-[#d1674a]" />
                      {snapshot.releases.branches.length} branches
                    </span>
                  </div>

                  {snapshot.releases.error ? (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
                      {snapshot.releases.error}
                    </div>
                  ) : null}

                  <div className="space-y-3">
                    {snapshot.releases.commits.map((c, idx) => (
                      <div
                        key={c.sha}
                        className={`rounded-xl border p-4 space-y-1.5 ${
                          idx === 0
                            ? 'border-[#d1674a]/45 bg-[#d1674a]/10'
                            : 'border-zinc-800/80 bg-zinc-950/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 text-xs font-mono text-zinc-300">
                            <GitCommit className="h-3.5 w-3.5 text-[#d1674a]" />
                            {c.shortSha}
                            {idx === 0 ? (
                              <span className="rounded-full bg-[#d1674a] px-2 py-0.5 text-[10px] font-semibold text-white">
                                LATEST
                              </span>
                            ) : null}
                          </span>
                          <span className="text-[11px] font-mono text-zinc-500">
                            {formatDateTime(c.date)}
                          </span>
                        </div>
                        <p className="text-sm text-zinc-100">{c.message}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="eng-card rounded-2xl p-6 space-y-5">
                  <div>
                    <h2 className="text-base font-semibold text-zinc-100">
                      Portal Live-Update Changelog
                    </h2>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Every 1-click config update you published from this dashboard
                    </p>
                  </div>

                  {snapshot.configHistory.length === 0 ? (
                    <EmptyPanel
                      title="No portal config publishes yet"
                      description="Publishing a change creates a dated entry with a restore option."
                    />
                  ) : (
                    <div className="space-y-3">
                      {snapshot.configHistory.map((entry, idx) => (
                        <div
                          key={entry.id}
                          className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4 space-y-1.5"
                        >
                          <div className="flex items-center justify-between text-xs font-mono text-zinc-500">
                            <span>{idx === 0 ? 'LAST PORTAL UPDATE' : 'PREVIOUS UPDATE'}</span>
                            <span>{formatDateTime(entry.publishedAt)}</span>
                          </div>
                          <p className="text-sm font-medium text-zinc-100">{entry.changeSummary}</p>
                          <p className="text-[11px] font-mono text-zinc-500">
                            Published by {entry.publishedBy}
                          </p>
                          <button
                            className="text-orange-200 text-xs"
                            onClick={async () => {
                              if (
                                !window.confirm(
                                  'Replace the current configuration with the version before this change?',
                                )
                              )
                                return;
                              const r = await fetch('/api/config', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  rollbackId: entry.id,
                                  updatedAt: snapshot.appConfig.updatedAt,
                                  changeSummary: 'Rollback of ' + entry.changeSummary,
                                }),
                              });
                              if (r.ok) location.reload();
                              else alert((await r.json()).error);
                            }}
                          >
                            Restore previous configuration
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </motion.section>
        </AnimatePresence>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: string;
  sub: string;
  icon?: ReactNode;
}) {
  const numericOnly = /^\d+$/.test(value);
  return (
    <SpotlightCard className="rounded-2xl p-5">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-400">{label}</span>
          {icon}
        </div>
        <div className="text-3xl font-semibold tracking-tight text-zinc-50 tabular-nums">
          {numericOnly ? <AnimatedNumber value={Number(value)} /> : value}
        </div>
        <p className="text-xs text-zinc-500 leading-relaxed">{sub}</p>
      </div>
    </SpotlightCard>
  );
}

function StatusRow({ name, ready, detail }: { name: string; ready: boolean; detail: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/70 bg-zinc-950/50 px-3.5 py-2.5">
      <div className="min-w-0">
        <p className="text-xs font-medium text-zinc-200 truncate">{name}</p>
        <p className="text-[11px] font-mono text-zinc-500 truncate">{detail}</p>
      </div>
      <span
        className={`h-2.5 w-2.5 shrink-0 rounded-full ${
          ready ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]' : 'bg-amber-400'
        }`}
      />
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-medium text-zinc-400">{label}</span>
      {children}
    </label>
  );
}

function EmptyPanel({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 p-8 text-center space-y-2">
      <p className="text-sm font-medium text-zinc-200">{title}</p>
      <p className="text-xs text-zinc-500 max-w-md mx-auto leading-relaxed">{description}</p>
    </div>
  );
}
