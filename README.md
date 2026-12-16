# NearMatch Admin — Owner Command Portal

Private, engineering-grade owner dashboard for **NearMatch** (`getsupport@nearmatch.in`).

## Modules Built (`v0.2`)

1. **Owner-Only Auth Gate (`/login`):** Supabase Auth strictly allowlisted to `ADMIN_OWNER_EMAIL` (`getsupport@nearmatch.in`). Every server route validates the owner session before querying `service_role`.
2. **Executive Overview:** Real-time profiles, matches, active subscribers, revenue, alerts/complaints, latest GitHub commit, Super Security Agent score, and service telemetry.
3. **Subscribers & Revenue Ledger:** Active, newly added (30d), left/churned (30d), start date, active-until date, store, and net INR revenue (`public.entitlements` + `public.subscription_events`).
4. **Downloads, Ratings & App Store Reviews:** Native ES256 App Store Connect API client (`src/lib/appstore.ts`) targeting App ID `6840116941`.
5. **Complaints & Safety Queue:** Connected directly to migration `0015` (`moderation_queue`, `claim_report`, `resolve_report`).
6. **Errors & Warnings Console:** Live auto-detected infrastructure/config alerts combined with persisted `public.system_events` incidents and 1-click resolution (`/api/events`).
7. **Super Security Agent (`/api/security-audit`):** 1-click live security auditor checking Portal Owner Auth, Browser Secret Isolation (`NEXT_PUBLIC_*` scan), Postgres RLS & Function Grants (`admin_security_inventory()`), Private Storage Buckets, Edge Function 401/signature rejection (`delete-account`, `verification-webhook`), and Production Expo OTA endpoint health — scored 0–100 and persisted in `public.security_audits`.
8. **1-Click Live App Config Publisher:** Edits and publishes `public.app_config` with live preview and immutable `app_config_history` audit trail.
9. **Past & New Release History:** Streams commits & branches from `YadavMatch/NearMatch.Rebuild` side-by-side with portal config updates.

## Setup

```bash
cp .env.example .env.local
# Fill in NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, and optional GITHUB_TOKEN / ASC keys
bun install
bun run dev    # http://localhost:3001
```

Apply [`supabase/0017_admin_portal_tables.sql`](supabase/0017_admin_portal_tables.sql) in your Supabase SQL Editor when ready to enable live 1-click Remote Config, INR subscription tracking, Errors & Warnings persistence, and Super Security Agent audit history.

## Production operations · 16 December 2026

Apply mobile repository migrations 0023–0027 after the portal tables. The remote client reads public configuration columns only. The owner dashboard uses server credentials for the ledger, moderation history, sales archive, campaign previews and configuration snapshots. Verify with Node 22 or newer from the project root.

- Run `node scripts/check-fixtures.cjs` locally. It uses synthetic data and no production accounts.
- Run `node scripts/verify-production.cjs` only in a trusted server environment with production variables. This refreshes the sales archive and persists a security audit. It previews each push segment without dispatching.
- Set ASC_VENDOR_NUMBER in addition to the Apple credentials. Set PUSH_DISPATCH_SECRET in both Supabase Edge and Vercel. Use a separate CRON_SECRET for Vercel. Keep all three server-only.
- The portal refreshes sales data and audits daily. Postgres monitors database health every 15 minutes and reconciles push tickets every five minutes. Ticket acceptance is distinct from device receipt.
- The release screen shows Apple data. Vercel, Expo and App Store Connect handle binary release, deployment and hosting rollback under their own authenticated sessions. In-app restore applies only to remote configuration.
- Revenue charts cover recorded INR sales and refunds. Sandbox transactions and foreign currencies are excluded. Physical device and payment tests require a separate controlled test session.

## Growth Agent

Apply supabase/growth.sql for private reports, aggregate conversation counts and public store releases. The daily Vercel monitor samples up to 20 search results in each of 12 storefronts. Search results can include adjacent social apps, vary by market and omit important releases. New app versions are research leads only.

The private dashboard runs independently of the owner’s Mac. After growth.sql, apply growth-cloud.sql and growth-rank.sql. Match the Vercel GROWTH_JOB_SECRET to the Vault secret nm_growth_automation_v1. Deploy the growth-rank Edge Function and the admin routes before applying growth-schedule.sql. Keep all credentials server-side.

Supabase starts preparation at 08:15 IST and retries at 08:35, 08:50 and 08:57. At 09:00 it publishes once per India date. The guard checks every ten minutes after publication time, retries missing reports and flags fallback reports. Inspect growth_drafts for method, diagnostic and timestamps. The model ranks existing experiments against news headlines and release notes. Treat the ideas as tests to run. Keyword matching provides a fallback.

## Push delivery

Apply push-authorized.sql after configuring the same signing secret. Delivery requires expo_push_access_token in Supabase Vault. The queue carries a signed job reference. The relay claims the payload once. The readiness check confirms secret presence only. Verify Expo ticket and receipt status separately.

The first-week metric counts active profiles aged 7–35 days with a reciprocal conversation within seven days of registration. It includes possible test accounts. The report uses aggregate numbers only.
