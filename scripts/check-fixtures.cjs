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
const crypto = require('node:crypto');
process.env.ADMIN_TOTP_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
process.env.ADMIN_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
process.env.ADMIN_OWNER_EMAIL = 'qa@example.invalid';
const totp = require('../src/lib/totp');
const input = Buffer.alloc(8);
input.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
const hash = crypto.createHmac('sha1', '12345678901234567890').update(input).digest();
const otp = String((hash.readUInt32BE(hash.at(-1) & 15) & 0x7fffffff) % 1000000).padStart(6, '0');
const session = totp.verifyTotpAndCreateSessionToken('qa@example.invalid', otp);
assert(session.ok && totp.verifySessionToken(session.token).valid);
console.log('Isolated TOTP and session passed');
const supa = require('../src/lib/supabase');
const github = require('../src/lib/github');
const apple = require('../src/lib/appstore');
github.fetchGitHubHistory = async () => ({ connected: true, commits: [], branches: [] });
apple.fetchAppStoreReviews = async () => ({
  configured: true,
  reviews: [],
  distribution: {},
  totalReviews: 0,
});
supa.isSupabaseAdminConfigured = () => true;
let rows = {
  profiles: [{ id: 'x', name: 'Fixture' }],
  entitlements: [{ user_id: 'x', tier: 'premium' }],
  subscription_events: [
    ...Array.from({ length: 501 }, () => ({
      user_id: 'x',
      event_type: 'renewed',
      amount_inr: 10,
      created_at: new Date().toISOString(),
    })),
    { user_id: 'x', event_type: 'refunded', amount_inr: 9, created_at: new Date().toISOString() },
    { user_id: 'x', event_type: 'renewed', amount_inr: 100, environment: 'SANDBOX' },
  ],
};
supa.getSupabaseAdmin = () => ({
  rpc: async () => ({ data: [] }),
  from: (k) => ({
    select() {
      return this;
    },
    order() {
      return this;
    },
    eq() {
      return this;
    },
    is() {
      return this;
    },
    limit() {
      return { data: [] };
    },
    maybeSingle() {
      return { data: null };
    },
    range(a, b) {
      return { data: (rows[k] || []).slice(a, b + 1) };
    },
  }),
});
(async () => {
  const snapshot = await require('../src/lib/portal-data').loadPortalSnapshot();
  assert.equal(snapshot.kpis.revenueInrTotal, 5001);
  assert.equal(snapshot.subscribers[0].revenueInr, 5001);
  console.log('503 billing rows, refund, sandbox exclusion and member total passed');
  const render = require('react-dom/server').renderToStaticMarkup,
    react = require('react');
  require.extensions['.tsx'] = function (m, path) {
    m._compile(
      ts.transpileModule(fs.readFileSync(path, 'utf8'), {
        compilerOptions: {
          jsx: ts.JsxEmit.ReactJSX,
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
        },
      }).outputText,
      path,
    );
  };
  const ops = require('../src/components/operations.tsx');
  for (const [name, props] of Object.entries({
    Revenue: { days: snapshot.revenueDays },
    Sales: {},
    Builds: {},
    Reply: { id: 'a' },
    Moderation: { members: snapshot.subscribers },
  }))
    assert(render(react.createElement(ops[name], props)).length > 40);
  console.log('Five additional UI panels render in isolation');
})();
