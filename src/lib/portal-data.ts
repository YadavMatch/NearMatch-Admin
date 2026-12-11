import { fetchAppStoreReviews, type AppStoreReviewsPayload } from '@/lib/appstore';
import { fetchGitHubHistory, type ReleaseTimelinePayload } from '@/lib/github';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase';

export type SubscriberRow = {
  userId: string;
  name: string;
  tier: 'free' | 'premium';
  status: 'active' | 'expired' | 'free';
  store: string | null;
  startedAt: string | null;
  expiresAt: string | null;
  updatedAt: string;
  revenueInr: number;
};

export type ComplaintRow = {
  id: string;
  status: 'open' | 'reviewing' | 'actioned' | 'dismissed';
  context: 'profile' | 'conversation';
  reason: string;
  createdAt: string;
  reporterId: string | null;
  reporterName: string;
  reportedId: string;
  reportedName: string;
  reportedTimes: number;
  reportedIsVisible: boolean;
};

export type AppConfigState = {
  welcomeHeadline: string;
  welcomeTagline: string;
  announcementBanner: string;
  announcementActive: boolean;
  dailyLikeCap: number;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  minSupportedVersion: string;
  updatedBy: string;
  updatedAt: string;
};

export type ConfigHistoryEntry = {
  id: string;
  changeSummary: string;
  publishedBy: string;
  publishedAt: string;
  previousConfig: Record<string, unknown>;
  nextConfig: Record<string, unknown>;
};

export type PortalSnapshot = {
  generatedAt: string;
  integrations: {
    supabaseAdmin: boolean;
    appConfigTableReady: boolean;
    subscriptionEventsTableReady: boolean;
    appStoreApi: boolean;
    githubApi: boolean;
  };
  kpis: {
    totalUsers: number;
    discoverableUsers: number;
    verifiedUsers: number;
    totalMatches: number;
    totalMessages: number;
    activeSubscribers: number;
    newSubscribers30d: number;
    churnedSubscribers30d: number;
    revenueInrTotal: number;
    openComplaints: number;
  };
  subscribers: SubscriberRow[];
  complaints: ComplaintRow[];
  appConfig: AppConfigState;
  configHistory: ConfigHistoryEntry[];
  appStore: AppStoreReviewsPayload;
  releases: ReleaseTimelinePayload;
};

const DEFAULT_CONFIG: AppConfigState = {
  welcomeHeadline: 'NearMatch',
  welcomeTagline: 'Warm connections. Real people. Real intentions.',
  announcementBanner: '',
  announcementActive: false,
  dailyLikeCap: 6,
  maintenanceMode: false,
  maintenanceMessage: '',
  minSupportedVersion: '1.0.0',
  updatedBy: 'getsupport@nearmatch.in',
  updatedAt: new Date(0).toISOString(),
};

export async function loadPortalSnapshot(): Promise<PortalSnapshot> {
  const admin = getSupabaseAdmin();
  const [appStore, releases] = await Promise.all([
    fetchAppStoreReviews(),
    fetchGitHubHistory(),
  ]);

  const base: PortalSnapshot = {
    generatedAt: new Date().toISOString(),
    integrations: {
      supabaseAdmin: isSupabaseAdminConfigured(),
      appConfigTableReady: false,
      subscriptionEventsTableReady: false,
      appStoreApi: appStore.configured,
      githubApi: releases.connected,
    },
    kpis: {
      totalUsers: 0,
      discoverableUsers: 0,
      verifiedUsers: 0,
      totalMatches: 0,
      totalMessages: 0,
      activeSubscribers: 0,
      newSubscribers30d: 0,
      churnedSubscribers30d: 0,
      revenueInrTotal: 0,
      openComplaints: 0,
    },
    subscribers: [],
    complaints: [],
    appConfig: DEFAULT_CONFIG,
    configHistory: [],
    appStore,
    releases,
  };

  if (!admin) {
    return base;
  }

  const [
    profilesRes,
    matchesCountRes,
    messagesCountRes,
    entitlementsRes,
    reportsRes,
    configRes,
    historyRes,
    subEventsRes,
  ] = await Promise.all([
    admin
      .from('profiles')
      .select('id, name, is_discoverable, verified, deleted_at, created_at')
      .is('deleted_at', null),
    admin.from('matches').select('id', { count: 'exact', head: true }),
    admin.from('messages').select('id', { count: 'exact', head: true }),
    admin
      .from('entitlements')
      .select('user_id, tier, expires_at, store, updated_at')
      .order('updated_at', { ascending: false }),
    admin.rpc('moderation_queue', { lim: 100 }),
    admin.from('app_config').select('*').eq('id', 1).maybeSingle(),
    admin
      .from('app_config_history')
      .select('id, change_summary, published_by, published_at, previous_config, next_config')
      .order('published_at', { ascending: false })
      .limit(20),
    admin
      .from('subscription_events')
      .select('user_id, event_type, amount_inr, started_at, expires_at, created_at')
      .order('created_at', { ascending: false })
      .limit(500),
  ]);

  const profiles = (profilesRes.data ?? []) as Array<{
    id: string;
    name: string;
    is_discoverable: boolean;
    verified: boolean;
    deleted_at: string | null;
    created_at: string;
  }>;
  const profileNameMap = new Map<string, string>();
  for (const p of profiles) {
    profileNameMap.set(p.id, p.name);
  }

  base.kpis.totalUsers = profiles.length;
  base.kpis.discoverableUsers = profiles.filter((p) => p.is_discoverable).length;
  base.kpis.verifiedUsers = profiles.filter((p) => p.verified).length;
  base.kpis.totalMatches = matchesCountRes.count ?? 0;
  base.kpis.totalMessages = messagesCountRes.count ?? 0;

  const nowMs = Date.now();
  const thirtyDaysAgoMs = nowMs - 30 * 24 * 60 * 60 * 1000;

  const revenueByUser = new Map<string, number>();
  const startByUser = new Map<string, string>();
  if (!subEventsRes.error && subEventsRes.data) {
    base.integrations.subscriptionEventsTableReady = true;
    const events = subEventsRes.data as Array<{
      user_id: string;
      event_type: string;
      amount_inr: number | string;
      started_at: string;
      created_at: string;
    }>;
    for (const ev of events) {
      const amt = Number(ev.amount_inr || 0);
      if (ev.event_type === 'started' || ev.event_type === 'renewed') {
        base.kpis.revenueInrTotal += amt;
        revenueByUser.set(ev.user_id, (revenueByUser.get(ev.user_id) ?? 0) + amt);
      } else if (ev.event_type === 'refunded') {
        base.kpis.revenueInrTotal -= amt;
      }
      if (!startByUser.has(ev.user_id) && ev.started_at) {
        startByUser.set(ev.user_id, ev.started_at);
      }
      const createdMs = Date.parse(ev.created_at);
      if (createdMs >= thirtyDaysAgoMs) {
        if (ev.event_type === 'started') {
          base.kpis.newSubscribers30d += 1;
        } else if (ev.event_type === 'cancelled' || ev.event_type === 'expired') {
          base.kpis.churnedSubscribers30d += 1;
        }
      }
    }
  }

  const entitlements = (entitlementsRes.data ?? []) as Array<{
    user_id: string;
    tier: 'free' | 'premium';
    expires_at: string | null;
    store: string | null;
    updated_at: string;
  }>;

  base.subscribers = entitlements.map((e) => {
    const expMs = e.expires_at ? Date.parse(e.expires_at) : null;
    const isActive = e.tier === 'premium' && (expMs === null || expMs > nowMs);
    const status: SubscriberRow['status'] =
      e.tier === 'premium' ? (isActive ? 'active' : 'expired') : 'free';
    if (isActive) {
      base.kpis.activeSubscribers += 1;
    }
    return {
      userId: e.user_id,
      name: profileNameMap.get(e.user_id) ?? e.user_id.slice(0, 8),
      tier: e.tier,
      status,
      store: e.store,
      startedAt: startByUser.get(e.user_id) ?? e.updated_at,
      expiresAt: e.expires_at,
      updatedAt: e.updated_at,
      revenueInr: revenueByUser.get(e.user_id) ?? 0,
    };
  });

  if (!reportsRes.error && Array.isArray(reportsRes.data)) {
    const rows = reportsRes.data as Array<{
      id: string;
      status: ComplaintRow['status'];
      context: ComplaintRow['context'];
      reason: string;
      created_at: string;
      reporter_id: string | null;
      reported_id: string;
      reported_times: number;
      reported_is_visible: boolean;
    }>;
    base.complaints = rows.map((r) => ({
      id: r.id,
      status: r.status,
      context: r.context,
      reason: r.reason,
      createdAt: r.created_at,
      reporterId: r.reporter_id,
      reporterName: r.reporter_id ? (profileNameMap.get(r.reporter_id) ?? r.reporter_id.slice(0, 8)) : 'Deleted user',
      reportedId: r.reported_id,
      reportedName: profileNameMap.get(r.reported_id) ?? r.reported_id.slice(0, 8),
      reportedTimes: Number(r.reported_times ?? 1),
      reportedIsVisible: Boolean(r.reported_is_visible),
    }));
    base.kpis.openComplaints = base.complaints.length;
  }

  if (!configRes.error && configRes.data) {
    base.integrations.appConfigTableReady = true;
    const cfg = configRes.data as Record<string, unknown>;
    base.appConfig = {
      welcomeHeadline: String(cfg.welcome_headline ?? DEFAULT_CONFIG.welcomeHeadline),
      welcomeTagline: String(cfg.welcome_tagline ?? DEFAULT_CONFIG.welcomeTagline),
      announcementBanner: String(cfg.announcement_banner ?? ''),
      announcementActive: Boolean(cfg.announcement_active),
      dailyLikeCap: Number(cfg.daily_like_cap ?? 6),
      maintenanceMode: Boolean(cfg.maintenance_mode),
      maintenanceMessage: String(cfg.maintenance_message ?? ''),
      minSupportedVersion: String(cfg.min_supported_version ?? '1.0.0'),
      updatedBy: String(cfg.updated_by ?? 'getsupport@nearmatch.in'),
      updatedAt: String(cfg.updated_at ?? DEFAULT_CONFIG.updatedAt),
    };
  }

  if (!historyRes.error && Array.isArray(historyRes.data)) {
    base.configHistory = (
      historyRes.data as Array<{
        id: string;
        change_summary: string;
        published_by: string;
        published_at: string;
        previous_config: Record<string, unknown>;
        next_config: Record<string, unknown>;
      }>
    ).map((h) => ({
      id: h.id,
      changeSummary: h.change_summary,
      publishedBy: h.published_by,
      publishedAt: h.published_at,
      previousConfig: h.previous_config ?? {},
      nextConfig: h.next_config ?? {},
    }));
  }

  return base;
}
