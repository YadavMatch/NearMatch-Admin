const ts = require('typescript'),
  requireModule = require('node:module'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const orig = requireModule._resolveFilename;
requireModule._resolveFilename = function (name, ...args) {
  return orig.call(
    this,
    name.startsWith('@/') ? process.cwd() + '/src/' + name.slice(2) : name,
    ...args,
  );
};
require.extensions['.ts'] = function (m, path) {
  m._compile(
    ts.transpileModule(fs.readFileSync(path, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    path,
  );
};
async function run() {
  const { loadPortalSnapshot } = require('../src/lib/portal-data');
  const { syncSales } = require('../src/lib/sales');
  const { appleAction } = require('../src/lib/appstore');
  const { getSupabaseAdmin, getSupabaseUrl } = require('../src/lib/supabase');
  const { runSuperSecurityAudit } = require('../src/lib/security-agent');
  const { getTotpSetupState } = require('../src/lib/totp');
  const db = getSupabaseAdmin();
  assert(
    db &&
      process.env.ADMIN_TOTP_SECRET &&
      process.env.ADMIN_SESSION_SECRET &&
      process.env.CRON_SECRET,
    'Server configuration missing',
  );
  assert((await getTotpSetupState()).enrolled, 'Enrollment required');
  const [snap, sales, builds] = await Promise.all([
    loadPortalSnapshot(),
    syncSales(),
    appleAction(),
  ]);
  const errors = snap.systemEvents.filter((x) => x.id.startsWith('read-'));
  console.log(
    'Dashboard checks',
    JSON.stringify({
      errors: errors.map((e) => [e.id, e.details]),
      db: snap.integrations,
      git: snap.releases.connected,
      branches: snap.releases.branches.length,
      apple: snap.appStore.error || 'ok',
      days: sales.data.length,
      builds: builds.builds.length,
    }),
  );
  assert(
    !errors.length &&
      snap.integrations.appConfigTableReady &&
      snap.appStore.configured &&
      !snap.appStore.error &&
      sales.data.length > 0 &&
      builds.builds.length > 0,
    'Production data unavailable',
  );
  const mobile = await fetch(
    getSupabaseUrl() +
      '/rest/v1/app_config?select=welcome_headline,welcome_tagline,announcement_banner,announcement_active,daily_like_cap,maintenance_mode,maintenance_message,min_supported_version,updated_at&id=eq.1',
    { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY } },
  );
  assert(
    mobile.ok && (await mobile.json())[0]?.daily_like_cap === snap.appConfig.dailyLikeCap,
    'Mobile config mismatch',
  );
  for (const audience of ['free', 'premium', 'inactive_3d', 'all']) {
    const { data, error } = await db.functions.invoke('push-dispatcher', {
      headers: { 'x-dispatch-secret': process.env.PUSH_DISPATCH_SECRET },
      body: { mode: 'preview', audience, campaignId: snap.pushCampaigns[0]?.id },
    });
    console.log('Preview', audience, data?.audience === audience, error?.context?.status);
    assert(
      !error && Number.isInteger(data?.recipients) && data?.audience === audience,
      'Push preview failed',
    );
  }
  const members = await db.from('admin_actions').select('action').limit(1);
  assert(!members.error, 'Moderation history unavailable');
  const audit = await runSuperSecurityAudit('production-verification');
  console.log('Audit', audit.persisted, audit.checks.map((x) => x.id + '=' + x.status).join(','));
  assert(
    audit.persisted &&
      audit.checks.some((x) => x.id === 'asc-api-readiness' && x.status === 'pass'),
    'Audit failed',
  );
}
run().catch((e) => {
  console.error('Failed check', e.name, String(e.message).slice(0, 200));
  process.exit(1);
});
