// Publish only structured research to the private dashboard. No account data or credentials in reports.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const cached = path.join(process.env.HOME, '.npm/_npx');
const cli =
  process.env.SUPABASE_BIN ||
  fs
    .readdirSync(cached)
    .map((n) => path.join(cached, n, 'node_modules/.bin/supabase'))
    .find((p) => fs.existsSync(p)) ||
  'supabase';
const cwd = path.join(process.env.HOME, 'Desktop/NearMatch.Rebuild');
assert.equal(
  fs.readFileSync(path.join(cwd, 'supabase/.temp/project-ref'), 'utf8').trim(),
  'gsogrvpstliezlurjsvf',
);
function query(sql, read = true) {
  const result = spawnSync(cli, ['db', 'query', '--remote', read ? '--read-only' : '--yes', sql], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, DO_NOT_TRACK: '1', SUPABASE_TELEMETRY_DISABLED: '1' },
    maxBuffer: 3000000,
  });
  if (result.status !== 0) throw Error('Research database unavailable. Check Supabase CLI access.');
  const data = JSON.parse(result.stdout);
  return data.rows;
}
if (process.argv[2] === 'context') {
  console.log(
    JSON.stringify(
      query(
        `select (select json_agg(x) from (select report_date,title,ideas from growth_briefs order by report_date desc limit 7)x) as briefs,(select json_agg(y) from (select distinct on (app_id) app_id,market,title,version, released,left(notes,380) notes from growth_releases where seen_at>=now()-interval '36 hours' and released>now()-interval '14 days' order by app_id,released desc limit 40)y) as listings`,
      ),
    ),
  );
} else if (process.argv[2] === 'publish') {
  const r = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
  assert(
    /^\d{4}-\d{2}-\d{2}$/.test(r.date) &&
      r.title &&
      r.summary &&
      Array.isArray(r.ideas) &&
      r.ideas.length <= 10,
  );
  for (const i of r.ideas) {
    for (const key of ['name', 'market', 'signal', 'test', 'measure', 'source', 'url'])
      assert(typeof i[key] === 'string' && i[key].trim() && i[key].length < 1200, key);
    const url = new URL(i.url);
    assert(url.protocol === 'https:' && !url.username && !url.password);
  }
  const encoded = Buffer.from(JSON.stringify(r)).toString('base64');
  assert(encoded.length < 50000);
  const rows = query(
    `with input as (select convert_from(decode('${encoded}','base64'),'utf8')::jsonb r)
 insert into growth_briefs(report_date,title,summary,ideas) select (r->>'date')::date,r->>'title',r->>'summary',r->'ideas' from input
 on conflict(report_date) do update set title=excluded.title,summary=excluded.summary,ideas=excluded.ideas,created_at=now()
 returning report_date,title,jsonb_array_length(ideas) as experiments`,
    false,
  );
  assert.equal(rows[0]?.report_date, r.date);
  console.log(rows);
} else throw Error('Use context or publish <report.json>');
