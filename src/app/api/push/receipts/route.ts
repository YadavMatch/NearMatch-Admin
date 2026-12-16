import { verifiedJob } from '@/lib/job-proof';
import { getSupabaseAdmin } from '@/lib/supabase';

export async function POST(req: Request) {
  if (!verifiedJob(req, 'receipts')) return new Response(null, { status: 401 });
  const db = getSupabaseAdmin();
  if (!db) return new Response(null, { status: 503 });
  const { data, error } = await db
    .from('push_receipts')
    .select('ticket')
    .is('result', null)
    .order('queued_at')
    .limit(1000);
  if (error || !data) return new Response(null, { status: 503 });
  const ids = data.map((row) => row.ticket);
  if (!ids.length) return new Response(null, { status: 204 });
  const response = await fetch('https://exp.host/--/api/v2/push/getReceipts', {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) return new Response(null, { status: 502 });
  const receipts = (await response.json()).data;
  if (!receipts) return new Response(null, { status: 502 });
  const groups = new Map<string, string[]>();
  for (const id of ids) {
    const r = receipts[id];
    if (!r) continue;
    const code = r.details?.error;
    const result =
      r.status === 'ok'
        ? 'ok'
        : typeof code === 'string' &&
            /^[A-Za-z]{1,64}$/.test(code) &&
            code !== 'ok'
          ? code
          : 'error';
    groups.set(result, [...(groups.get(result) ?? []), id]);
  }
  for (const [result, keys] of groups) {
    const { error } = await db
      .from('push_receipts')
      .update({ result, checked_at: new Date().toISOString() })
      .in('ticket', keys)
      .is('result', null);
    if (error) return new Response(null, { status: 503 });
  }
  return new Response(null, { status: 204 });
}
