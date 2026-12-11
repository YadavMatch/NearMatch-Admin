import { ADMIN_OWNER_EMAIL } from '@/lib/auth';
import { isAppStoreApiConfigured } from '@/lib/appstore';
import { getSupabaseAdmin, getSupabaseUrl, isSupabaseAuthConfigured } from '@/lib/supabase';

export type SecurityCheckStatus = 'pass' | 'warning' | 'critical';

export type SecurityCheckItem = {
  id: string;
  category: 'Portal Auth' | 'Secrets & Env' | 'Database & RLS' | 'Edge Functions' | 'Storage & Privacy' | 'Delivery & OTA';
  title: string;
  status: SecurityCheckStatus;
  evidence: string;
  remediation?: string;
};

export type SecurityAuditReport = {
  id?: string;
  runAt: string;
  triggeredBy: string;
  score: number;
  passedCount: number;
  warningCount: number;
  criticalCount: number;
  checks: SecurityCheckItem[];
  persisted: boolean;
};

async function probeEndpointStatus(
  url: string,
  init: RequestInit,
): Promise<{ status: number | null; error?: string }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(url, { ...init, cache: 'no-store', signal: controller.signal });
    clearTimeout(timer);
    return { status: res.status };
  } catch (err) {
    return { status: null, error: err instanceof Error ? err.message : 'Network error' };
  }
}

/**
 * Super Security Agent: runs live deterministic security checks across the
 * NearMatch-Admin portal, env hygiene, Supabase RLS/storage, Edge Functions,
 * and live Expo OTA delivery.
 */
export async function runSuperSecurityAudit(triggeredBy: string): Promise<SecurityAuditReport> {
  const checks: SecurityCheckItem[] = [];
  const supabaseUrl = getSupabaseUrl();

  // 1. Portal Auth Allowlist
  checks.push({
    id: 'portal-owner-allowlist',
    category: 'Portal Auth',
    title: 'Owner Email Allowlist Enforced',
    status: ADMIN_OWNER_EMAIL === 'getsupport@nearmatch.in' ? 'pass' : 'warning',
    evidence: `Active allowlist: ${ADMIN_OWNER_EMAIL} (enforced server-side on every page and API route).`,
    remediation:
      ADMIN_OWNER_EMAIL !== 'getsupport@nearmatch.in'
        ? 'Confirm ADMIN_OWNER_EMAIL in .env.local matches getsupport@nearmatch.in.'
        : undefined,
  });

  // 2. Client-Exposed Secret Leak Scan
  const leakedPublicKeys = Object.keys(process.env).filter(
    (k) =>
      k.startsWith('NEXT_PUBLIC_') &&
      /(SERVICE_ROLE|SECRET|PRIVATE_KEY|GITHUB_TOKEN|PASSWORD)/i.test(k),
  );
  checks.push({
    id: 'env-secret-isolation',
    category: 'Secrets & Env',
    title: 'Zero Server Secrets Exposed to Browser',
    status: leakedPublicKeys.length === 0 ? 'pass' : 'critical',
    evidence:
      leakedPublicKeys.length === 0
        ? 'No sensitive secret keys match NEXT_PUBLIC_* environment prefixes.'
        : `Dangerous public env keys detected: ${leakedPublicKeys.join(', ')}`,
    remediation:
      leakedPublicKeys.length > 0
        ? 'Remove the NEXT_PUBLIC_ prefix immediately and rotate the exposed credentials.'
        : undefined,
  });

  // 3. Supabase Auth & Service Role Configuration
  const admin = getSupabaseAdmin();
  checks.push({
    id: 'supabase-server-credentials',
    category: 'Secrets & Env',
    title: 'Supabase Auth & Server Admin Key Posture',
    status: admin && isSupabaseAuthConfigured() ? 'pass' : 'warning',
    evidence:
      admin && isSupabaseAuthConfigured()
        ? `Connected to ${supabaseUrl} with server-only service_role and browser anon key.`
        : 'Missing NEXT_PUBLIC_SUPABASE_ANON_KEY or SUPABASE_SERVICE_ROLE_KEY in .env.local.',
    remediation:
      !admin || !isSupabaseAuthConfigured()
        ? 'Populate .env.local from .env.example (never commit .env.local to git).'
        : undefined,
  });

  // 4. App Store Connect API Key Configuration
  checks.push({
    id: 'asc-api-readiness',
    category: 'Secrets & Env',
    title: 'App Store Connect ES256 Signing Credentials',
    status: isAppStoreApiConfigured() ? 'pass' : 'warning',
    evidence: isAppStoreApiConfigured()
      ? 'ASC_ISSUER_ID, ASC_KEY_ID, and ASC_PRIVATE_KEY_BASE64 configured server-side.'
      : 'Phase 2 App Store Connect .p8 key not configured yet (Downloads & Reviews awaiting key).',
    remediation: !isAppStoreApiConfigured()
      ? 'Add ASC_ISSUER_ID, ASC_KEY_ID, and ASC_PRIVATE_KEY_BASE64 in .env.local for live App Store reviews.'
      : undefined,
  });

  // 5. Live Edge Function Unauthorized-Rejection Probes (in parallel)
  const [deleteProbe, webhookProbe, otaProbe] = await Promise.all([
    probeEndpointStatus(`${supabaseUrl}/functions/v1/delete-account`, { method: 'POST' }),
    probeEndpointStatus(`${supabaseUrl}/functions/v1/verification-webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    }),
    probeEndpointStatus('https://u.expo.dev/084a73e0-c7b8-4b28-969d-c2c0a5181b54', {
      method: 'GET',
      headers: {
        'expo-platform': 'ios',
        'expo-runtime-version': '4b52cd0513c980ce3116b6b41e428bd29d6bdd38',
        'expo-channel-name': 'production',
        'expo-protocol-version': '1',
      },
    }),
  ]);

  checks.push({
    id: 'edge-delete-account-auth',
    category: 'Edge Functions',
    title: 'delete-account Rejects Unauthenticated Requests',
    status: deleteProbe.status === 401 ? 'pass' : deleteProbe.status === 200 ? 'critical' : 'warning',
    evidence:
      deleteProbe.status !== null
        ? `Unsigned POST to /functions/v1/delete-account returned HTTP ${deleteProbe.status}.`
        : `Probe failed: ${deleteProbe.error}`,
    remediation:
      deleteProbe.status !== 401
        ? 'Ensure delete-account is deployed with verify_jwt: true and strict Bearer token checks.'
        : undefined,
  });

  checks.push({
    id: 'edge-verification-webhook-sig',
    category: 'Edge Functions',
    title: 'verification-webhook Rejects Unsigned Webhooks',
    status:
      webhookProbe.status === 401
        ? 'pass'
        : webhookProbe.status === 200
          ? 'critical'
          : 'warning',
    evidence:
      webhookProbe.status !== null
        ? `Unsigned POST to /functions/v1/verification-webhook returned HTTP ${webhookProbe.status}.`
        : `Probe failed: ${webhookProbe.error}`,
    remediation:
      webhookProbe.status !== 401
        ? 'Verify PERSONA_WEBHOOK_SECRET is configured and signature validation rejects unsigned payloads with 401.'
        : undefined,
  });

  checks.push({
    id: 'expo-ota-endpoint',
    category: 'Delivery & OTA',
    title: 'Production Expo OTA Manifest Endpoint Health',
    status:
      otaProbe.status === 200 || otaProbe.status === 204
        ? 'pass'
        : 'warning',
    evidence:
      otaProbe.status !== null
        ? `u.expo.dev production manifest endpoint responded with HTTP ${otaProbe.status}.`
        : `Probe failed: ${otaProbe.error}`,
    remediation:
      otaProbe.status !== 200 && otaProbe.status !== 204
        ? 'Verify EAS Update channel "production" and project ID 084a73e0-c7b8-4b28-969d-c2c0a5181b54.'
        : undefined,
  });

  // 6. Live Database RLS, Function Grants & Private Storage Bucket Inspection
  if (admin) {
    const [invRes, bucketsRes] = await Promise.all([
      admin.rpc('admin_security_inventory'),
      admin.storage.listBuckets(),
    ]);

    if (!invRes.error && invRes.data) {
      const inv = invRes.data as {
        tables_total?: number;
        tables_without_rls?: string[];
        anon_can_execute_is_blocked?: boolean;
        public_buckets?: string[];
      };
      const noRls = inv.tables_without_rls ?? [];
      checks.push({
        id: 'db-rls-coverage',
        category: 'Database & RLS',
        title: '100% Row-Level Security Coverage on public Schema',
        status: noRls.length === 0 ? 'pass' : 'critical',
        evidence:
          noRls.length === 0
            ? `All ${inv.tables_total ?? 0} tables in public have rowsecurity = true.`
            : `Tables missing RLS: ${noRls.join(', ')}`,
        remediation:
          noRls.length > 0
            ? 'Enable RLS immediately with ALTER TABLE public.<table> ENABLE ROW LEVEL SECURITY;'
            : undefined,
      });

      checks.push({
        id: 'db-is-blocked-grant',
        category: 'Database & RLS',
        title: 'SECURITY DEFINER Function Grant Tightness (is_blocked)',
        status: inv.anon_can_execute_is_blocked ? 'warning' : 'pass',
        evidence: inv.anon_can_execute_is_blocked
          ? 'Role anon still holds EXECUTE privilege on public.is_blocked(uuid, uuid).'
          : 'anon cannot execute public.is_blocked(uuid, uuid).',
        remediation: inv.anon_can_execute_is_blocked
          ? 'Run: REVOKE EXECUTE ON FUNCTION public.is_blocked(uuid, uuid) FROM anon, public;'
          : undefined,
      });
    } else {
      checks.push({
        id: 'db-security-rpc-ready',
        category: 'Database & RLS',
        title: 'Live Postgres Security Inventory RPC (0017)',
        status: 'warning',
        evidence: 'admin_security_inventory() RPC is not applied yet.',
        remediation: 'Apply supabase/0017_admin_portal_tables.sql in Supabase SQL Editor to unlock live RLS & grant scanning.',
      });
    }

    if (!bucketsRes.error && bucketsRes.data) {
      const publicBuckets = bucketsRes.data.filter((b) => b.public).map((b) => b.name);
      checks.push({
        id: 'storage-private-photos',
        category: 'Storage & Privacy',
        title: 'Private Profile Photo Bucket Enforcement',
        status: publicBuckets.length === 0 ? 'pass' : 'critical',
        evidence:
          publicBuckets.length === 0
            ? `All ${bucketsRes.data.length} storage bucket(s) are private (signed URLs only).`
            : `Public storage buckets detected: ${publicBuckets.join(', ')}`,
        remediation:
          publicBuckets.length > 0
            ? 'Set profile-photos bucket to Private in Supabase Storage immediately.'
            : undefined,
      });
    }
  } else {
    checks.push({
      id: 'db-rls-unconnected',
      category: 'Database & RLS',
      title: 'Live Database & Storage Audit',
      status: 'warning',
      evidence: 'Skipped — SUPABASE_SERVICE_ROLE_KEY not configured in .env.local yet.',
      remediation: 'Add SUPABASE_SERVICE_ROLE_KEY to .env.local so the Super Security Agent can inspect live RLS and storage buckets.',
    });
  }

  const passedCount = checks.filter((c) => c.status === 'pass').length;
  const warningCount = checks.filter((c) => c.status === 'warning').length;
  const criticalCount = checks.filter((c) => c.status === 'critical').length;
  const rawScore = Math.max(0, 100 - criticalCount * 28 - warningCount * 8);

  let persisted = false;
  let id: string | undefined;
  if (admin) {
    const insertRes = await admin
      .from('security_audits')
      .insert({
        score: rawScore,
        passed_count: passedCount,
        warning_count: warningCount,
        critical_count: criticalCount,
        checks,
        triggered_by: triggeredBy,
      })
      .select('id')
      .maybeSingle();

    if (!insertRes.error && insertRes.data) {
      persisted = true;
      id = String((insertRes.data as { id: string }).id);
    }
  }

  return {
    id,
    runAt: new Date().toISOString(),
    triggeredBy,
    score: rawScore,
    passedCount,
    warningCount,
    criticalCount,
    checks,
    persisted,
  };
}
