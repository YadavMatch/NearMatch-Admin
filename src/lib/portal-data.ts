import { fetchAppStoreReviews, type AppStoreReviewsPayload } from '@/lib/appstore';
import { fetchGitHubHistory, type ReleaseTimelinePayload } from '@/lib/github';
import { type SecurityAuditReport, type SecurityCheckItem } from '@/lib/security-agent';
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

export type PushCampaignRow = {
  id: string;
  name: string;
  cadence: '4x_daily' | '3x_daily' | '2x_daily' | '1x_daily' | '3x_weekly' | 'one_time';
  scheduleSlotsIst: string[];
  audience: 'all' | 'free' | 'premium' | 'inactive_3d';
  active: boolean;
  rotateIndex: number;
  lastSentAt: string | null;
  totalSent: number;
};

export type PushTemplateRow = {
  id: string;
  slotVibe: string;
  title: string;
  body: string;
  active: boolean;
  timesSent: number;
};

export type PushDeliveryRow = {
  id: string;
  title: string;
  body: string;
  recipientsCount: number;
  deliveredCount: number;
  failedCount: number;
  errorSummary: string | null;
  dispatchedAt: string;
};

export type SystemEventRow = {
  id: string;
  severity: 'error' | 'warning' | 'info';
  source: 'mobile' | 'admin' | 'supabase' | 'appstore' | 'eas' | 'security';
  title: string;
  details: string;
  resolved: boolean;
  createdAt: string;
  liveDetected?: boolean;
};

export type PortalSnapshot = {
  generatedAt: string;
  integrations: {
    supabaseAdmin: boolean;
    appConfigTableReady: boolean;
    subscriptionEventsTableReady: boolean;
    systemEventsTableReady: boolean;
    securityAuditsTableReady: boolean;
    pushAuthorized: boolean;
    pushCampaignsTableReady: boolean;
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
    openErrors: number;
    openWarnings: number;
  };
  revenueDays: Record<string, number>;
  subscribers: SubscriberRow[];
  complaints: ComplaintRow[];
  systemEvents: SystemEventRow[];
  securityAudits: SecurityAuditReport[];
  pushCampaigns: PushCampaignRow[];
  pushTemplates: PushTemplateRow[];
  pushDeliveries: PushDeliveryRow[];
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
  const [appStore, releases] = await Promise.all([fetchAppStoreReviews(), fetchGitHubHistory()]);

  const liveDetectedEvents: SystemEventRow[] = [];
  const nowIso = new Date().toISOString();

  if (!isSupabaseAdminConfigured()) {
    liveDetectedEvents.push({
      id: 'live-supabase-admin-missing',
      severity: 'error',
      source: 'admin',
      title: 'SUPABASE_SERVICE_ROLE_KEY not configured in .env.local',
      details:
        'Server-side queries for profiles, subscribers, complaints, and security inventory require SUPABASE_SERVICE_ROLE_KEY in .env.local.',
      resolved: false,
      createdAt: nowIso,
      liveDetected: true,
    });
  }

  if (!appStore.configured) {
    liveDetectedEvents.push({
      id: 'live-asc-not-configured',
      severity: 'warning',
      source: 'appstore',
      title: 'App Store Connect API credentials not connected yet',
      details:
        'Add ASC_ISSUER_ID, ASC_KEY_ID, and ASC_PRIVATE_KEY_BASE64 in .env.local to stream live downloads, star ratings, and customer reviews.',
      resolved: false,
      createdAt: nowIso,
      liveDetected: true,
    });
  } else if (appStore.error) {
    liveDetectedEvents.push({
      id: 'live-asc-error',
      severity: 'error',
      source: 'appstore',
      title: 'App Store Connect API returned an error',
      details: appStore.error,
      resolved: false,
      createdAt: nowIso,
      liveDetected: true,
    });
  }

  if (!releases.connected && releases.error) {
    liveDetectedEvents.push({
      id: 'live-github-warning',
      severity: 'warning',
      source: 'admin',
      title: 'GitHub commit feed requires authentication',
      details: releases.error,
      resolved: false,
      createdAt: nowIso,
      liveDetected: true,
    });
  }

  const base: PortalSnapshot = {
    generatedAt: nowIso,
    integrations: {
      supabaseAdmin: isSupabaseAdminConfigured(),
      appConfigTableReady: false,
      subscriptionEventsTableReady: false,
      systemEventsTableReady: false,
      securityAuditsTableReady: false,
      pushAuthorized: false,
      pushCampaignsTableReady: false,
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
      openErrors: 0,
      openWarnings: 0,
    },
    revenueDays: {},
    subscribers: [],
    complaints: [],
    systemEvents: liveDetectedEvents,
    securityAudits: [],
    pushCampaigns: [],
    pushTemplates: [],
    pushDeliveries: [],
    appConfig: DEFAULT_CONFIG,
    configHistory: [],
    appStore,
    releases,
  };

  if (admin) {
    async function pages(table: string, columns: string, order: string, activeOnly = false) {
      const data: Record<string, unknown>[] = [];
      for (let start = 0; ; start += 500) {
        let q = admin!.from(table).select(columns).order(order);
        if (activeOnly) q = q.is('deleted_at', null);
        const page = await q.range(start, start + 499);
        if (page.error) return { data: null, error: page.error };
        data.push(...(page.data as unknown as Record<string, unknown>[]));
        if (page.data.length < 500) return { data, error: null };
      }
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
      sysEventsRes,
      secAuditsRes,
      pushCampaignsRes,
      pushTemplatesRes,
      pushDeliveriesRes,
    ] = await Promise.all([
      pages('profiles', 'id, name, is_discoverable, verified, deleted_at, created_at', 'id', true),
      admin.from('matches').select('id', { count: 'exact', head: true }),
      admin.from('messages').select('id', { count: 'exact', head: true }),
      pages('entitlements', 'user_id, tier, expires_at, store, updated_at', 'user_id', false),
      admin.rpc('moderation_queue', { lim: 100 }),
      admin.from('app_config').select('*').eq('id', 1).maybeSingle(),
      admin
        .from('app_config_history')
        .select('id, change_summary, published_by, published_at, previous_config, next_config')
        .order('published_at', { ascending: false })
        .limit(20),
      pages(
        'subscription_events',
        'id,user_id,event_type,amount_inr,started_at,created_at,environment,currency,original_amount',
        'id',
        false,
      ),
      admin
        .from('system_events')
        .select('id, severity, source, title, details, resolved, created_at')
        .order('created_at', { ascending: false })
        .limit(100),
      admin
        .from('security_audits')
        .select(
          'id, score, passed_count, warning_count, critical_count, checks, triggered_by, created_at',
        )
        .order('created_at', { ascending: false })
        .limit(10),
      admin
        .from('push_campaigns')
        .select(
          'id, name, cadence, schedule_slots_ist, audience, active, rotate_index, last_sent_at, total_sent',
        )
        .order('created_at', { ascending: true }),
      admin
        .from('push_templates')
        .select('id, slot_vibe, title, body, active, times_sent')
        .order('created_at', { ascending: true }),
      admin
        .from('push_deliveries')
        .select(
          'id, title, body, recipients_count, delivered_count, failed_count, error_summary, dispatched_at',
        )
        .order('dispatched_at', { ascending: false })
        .limit(20),
    ]);

    for (const [name, result] of Object.entries({
      profilesRes,
      matchesCountRes,
      messagesCountRes,
      entitlementsRes,
      reportsRes,
      configRes,
      historyRes,
      subEventsRes,
      sysEventsRes,
      secAuditsRes,
      pushCampaignsRes,
      pushTemplatesRes,
      pushDeliveriesRes,
    })) {
      if (result.error)
        liveDetectedEvents.push({
          id: 'read-' + name,
          severity: 'error',
          source: 'supabase',
          title: 'Data unavailable · ' + name.replace(/Res$/, ''),
          details: result.error.message,
          createdAt: nowIso,
          resolved: false,
          liveDetected: true,
        });
    }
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
      const started = new Set<string>(),
        churned = new Set<string>();
      for (const ev of subEventsRes.data ?? []) {
        if (ev.environment === 'SANDBOX') continue;
        const user = String(ev.user_id);
        const kind = ev.event_type;
        const sign = kind === 'refunded' ? -1 : kind === 'renewed' || kind === 'started' ? 1 : 0;
        const amount = sign * Math.round(Number(ev.amount_inr) * 100);
        const date = String(ev.started_at || ev.created_at);
        const day = new Date(Date.parse(String(ev.created_at)) + 19800000)
          .toISOString()
          .slice(0, 10);
        base.revenueDays[day] = (base.revenueDays[day] ?? 0) + amount;
        base.kpis.revenueInrTotal += amount;
        revenueByUser.set(user, (revenueByUser.get(user) ?? 0) + amount);
        if (kind === 'started' && (!startByUser.has(user) || date < startByUser.get(user)!))
          startByUser.set(user, date);
        if (Date.parse(String(ev.created_at)) >= thirtyDaysAgoMs) {
          if (kind === 'started') started.add(user);
          if (['cancelled', 'expired', 'refunded'].includes(String(kind))) churned.add(user);
        }
      }
      const archived = await pages('archived_sales', 'day,net_inr', 'day');
      if (archived.error)
        liveDetectedEvents.push({
          id: 'read-archive',
          severity: 'error',
          source: 'supabase',
          title: 'Revenue archive unavailable',
          details: archived.error.message,
          createdAt: nowIso,
          resolved: false,
          liveDetected: true,
        });
      for (const row of archived.data ?? []) {
        const day = String(row.day),
          cents = Math.round(Number(row.net_inr) * 100);
        base.revenueDays[day] = (base.revenueDays[day] ?? 0) + cents;
        base.kpis.revenueInrTotal += cents;
      }
      base.kpis.newSubscribers30d = started.size;
      base.kpis.churnedSubscribers30d = churned.size;
      base.kpis.revenueInrTotal /= 100;
      for (const k of Object.keys(base.revenueDays)) base.revenueDays[k] /= 100;
    }

    const entitlements = (entitlementsRes.data ?? []) as Array<{
      user_id: string;
      tier: 'free' | 'premium';
      expires_at: string | null;
      store: string | null;
      updated_at: string;
    }>;

    base.subscribers = entitlements
      .filter((e) => profileNameMap.has(e.user_id))
      .map((e) => {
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
          startedAt: startByUser.get(e.user_id) ?? null,
          expiresAt: e.expires_at,
          updatedAt: e.updated_at,
          revenueInr: (revenueByUser.get(e.user_id) ?? 0) / 100,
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
        reporterName: r.reporter_id
          ? (profileNameMap.get(r.reporter_id) ?? r.reporter_id.slice(0, 8))
          : 'Deleted user',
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
    } else {
      liveDetectedEvents.push({
        id: 'live-0017-not-applied',
        severity: 'warning',
        source: 'supabase',
        title: 'Migration 0017 (Admin Portal Tables) not applied yet',
        details:
          'Apply supabase/0017_admin_portal_tables.sql in Supabase SQL Editor to enable 1-click Remote Config, persistent Errors & Warnings logging, and Super Security Agent audit history.',
        resolved: false,
        createdAt: nowIso,
        liveDetected: true,
      });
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

    if (!sysEventsRes.error && Array.isArray(sysEventsRes.data)) {
      base.integrations.systemEventsTableReady = true;
      const dbEvents: SystemEventRow[] = (
        sysEventsRes.data as Array<{
          id: string;
          severity: SystemEventRow['severity'];
          source: SystemEventRow['source'];
          title: string;
          details: string;
          resolved: boolean;
          created_at: string;
        }>
      ).map((ev) => ({
        id: ev.id,
        severity: ev.severity,
        source: ev.source,
        title: ev.title,
        details: ev.details,
        resolved: Boolean(ev.resolved),
        createdAt: ev.created_at,
      }));
      base.systemEvents = [...liveDetectedEvents, ...dbEvents];
    }

    if (!secAuditsRes.error && Array.isArray(secAuditsRes.data)) {
      base.integrations.securityAuditsTableReady = true;
      base.securityAudits = (
        secAuditsRes.data as Array<{
          id: string;
          score: number;
          passed_count: number;
          warning_count: number;
          critical_count: number;
          checks: SecurityCheckItem[];
          triggered_by: string;
          created_at: string;
        }>
      ).map((a) => ({
        id: a.id,
        runAt: a.created_at,
        triggeredBy: a.triggered_by,
        score: Number(a.score ?? 0),
        passedCount: Number(a.passed_count ?? 0),
        warningCount: Number(a.warning_count ?? 0),
        criticalCount: Number(a.critical_count ?? 0),
        checks: Array.isArray(a.checks) ? a.checks : [],
        persisted: true,
      }));
    }

    if (!pushCampaignsRes.error && Array.isArray(pushCampaignsRes.data)) {
      base.integrations.pushCampaignsTableReady = true;
      base.integrations.pushAuthorized = (await admin.rpc('expo_push_ready')).data === true;
      base.pushCampaigns = (
        pushCampaignsRes.data as Array<{
          id: string;
          name: string;
          cadence: PushCampaignRow['cadence'];
          schedule_slots_ist: string[];
          audience: PushCampaignRow['audience'];
          active: boolean;
          rotate_index: number;
          last_sent_at: string | null;
          total_sent: number;
        }>
      ).map((c) => ({
        id: c.id,
        name: c.name,
        cadence: c.cadence,
        scheduleSlotsIst: Array.isArray(c.schedule_slots_ist) ? c.schedule_slots_ist : [],
        audience: c.audience,
        active: Boolean(c.active),
        rotateIndex: Number(c.rotate_index ?? 0),
        lastSentAt: c.last_sent_at,
        totalSent: Number(c.total_sent ?? 0),
      }));
    }

    if (!pushTemplatesRes.error && Array.isArray(pushTemplatesRes.data)) {
      base.pushTemplates = (
        pushTemplatesRes.data as Array<{
          id: string;
          slot_vibe: string;
          title: string;
          body: string;
          active: boolean;
          times_sent: number;
        }>
      ).map((t) => ({
        id: t.id,
        slotVibe: t.slot_vibe,
        title: t.title,
        body: t.body,
        active: Boolean(t.active),
        timesSent: Number(t.times_sent ?? 0),
      }));
    }

    if (!pushDeliveriesRes.error && Array.isArray(pushDeliveriesRes.data)) {
      base.pushDeliveries = (
        pushDeliveriesRes.data as Array<{
          id: string;
          title: string;
          body: string;
          recipients_count: number;
          delivered_count: number;
          failed_count: number;
          error_summary: string | null;
          dispatched_at: string;
        }>
      ).map((d) => ({
        id: d.id,
        title: d.title,
        body: d.body,
        recipientsCount: Number(d.recipients_count ?? 0),
        deliveredCount: Number(d.delivered_count ?? 0),
        failedCount: Number(d.failed_count ?? 0),
        errorSummary: d.error_summary,
        dispatchedAt: d.dispatched_at,
      }));
    }
  }

  base.kpis.openErrors = base.systemEvents.filter(
    (e) => !e.resolved && e.severity === 'error',
  ).length;
  base.kpis.openWarnings = base.systemEvents.filter(
    (e) => !e.resolved && e.severity === 'warning',
  ).length;

  return base;
}
