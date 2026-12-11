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
