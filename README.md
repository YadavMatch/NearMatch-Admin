# NearMatch Admin — Owner Command Portal

Private, engineering-grade owner dashboard for **NearMatch** (`getsupport@nearmatch.in`).

## Phase 1 Included Modules

1. **Owner-Only Auth Gate (`/login`):** Supabase Auth strictly allowlisted to `ADMIN_OWNER_EMAIL` (`getsupport@nearmatch.in`). Every server route validates the owner session before querying `service_role`.
2. **Executive Overview:** Real-time profiles, matches, active subscribers, revenue, open complaints, latest GitHub commit, and service telemetry.
3. **Subscribers & Revenue Ledger:** Active, newly added (30d), left/churned (30d), start date, active-until date, store, and net INR revenue (backed by `public.entitlements` + `public.subscription_events`).
4. **Downloads, Ratings & App Store Reviews:** Native ES256 App Store Connect API client (`src/lib/appstore.ts`) targeting App ID `6840116941`.
5. **Complaints & Safety Queue:** Connected directly to migration `0015` (`moderation_queue`, `claim_report`, `resolve_report`).
6. **1-Click Live App Config Publisher:** Edits and publishes `public.app_config` with live preview and immutable `app_config_history` audit trail.
7. **Past & New Release History:** Streams commits & branches from `YadavMatch/NearMatch.Rebuild` side-by-side with portal config updates.

## Setup

```bash
cp .env.example .env.local
# Fill in NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, and optional GITHUB_TOKEN / ASC keys
bun install
bun run dev    # http://localhost:3001
```

Apply [`supabase/0017_admin_portal_tables.sql`](supabase/0017_admin_portal_tables.sql) in your Supabase SQL Editor when you're ready to enable live 1-click Remote Config and INR subscription event tracking.
