import { getOwnerSession } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase';
export async function GET() {
  if (!(await getOwnerSession()).authorized) return new Response(null, { status: 401 });
  const db = getSupabaseAdmin();
  if (!db) return new Response(null, { status: 503 });
  const [briefs, scans, apps, metrics] = await Promise.all([
    db
      .from('growth_briefs')
      .select('report_date,title,summary,ideas,method,created_at')
      .order('report_date', { ascending: false })
      .limit(30),
    db.from('growth_scans').select('*').order('day', { ascending: false }).limit(1),
    db.from('growth_releases').select('*').order('released', { ascending: false }).limit(1000),
    db.rpc('growth_metrics'),
  ]);
  if ([briefs, scans, apps, metrics].some((x) => x.error))
    return new Response(null, { status: 503 });
  return Response.json(
    { briefs: briefs.data, scan: scans.data?.[0], apps: apps.data, metrics: metrics.data },
    { headers: { 'Cache-Control': 'private,no-store' } },
  );
}
