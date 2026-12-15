import { scanMarkets } from '@/lib/growth';
import { runSuperSecurityAudit } from '@/lib/security-agent';
import { syncSales } from '@/lib/sales';
import { getSupabaseAdmin } from '@/lib/supabase';
export const maxDuration = 60;
export async function GET(req: Request) {
  if (
    !process.env.CRON_SECRET ||
    req.headers.get('authorization') !== 'Bearer ' + process.env.CRON_SECRET
  )
    return new Response(null, { status: 401 });
  const db = getSupabaseAdmin();
  if (!db) return new Response(null, { status: 503 });
  const [audit, sales, markets] = await Promise.allSettled([
    runSuperSecurityAudit('daily-monitor'),
    syncSales(),
    scanMarkets(),
  ]);
  const failures: string[] = [];
  if (markets.status === 'rejected' || markets.value.markets.length < 12)
    failures.push('Growth Agent market scan incomplete');
  if (audit.status === 'rejected' || !audit.value.persisted) failures.push('Security scan failed');
  else
    for (const check of audit.value.checks) if (check.status !== 'pass') failures.push(check.title);
  if (sales.status === 'rejected' || sales.value.missing > 4)
    failures.push('Check Apple reporting gaps');
  const current = await db
    .from('system_events')
    .select('id,title')
    .eq('source', 'security')
    .eq('details', 'Daily automated scan')
    .eq('resolved', false);
  if (current.error) return new Response(null, { status: 503 });
  for (const row of current.data)
    if (!failures.includes(row.title))
      await db
        .from('system_events')
        .update({
          resolved: true,
          resolved_at: new Date().toISOString(),
          resolved_by: 'daily-monitor',
        })
        .eq('id', row.id)
        .throwOnError();
  for (const title of failures)
    if (!current.data.some((r) => r.title === title))
      await db
        .from('system_events')
        .insert({ severity: 'warning', source: 'security', title, details: 'Daily automated scan' })
        .throwOnError();
  return Response.json({ issues: failures.length });
}
