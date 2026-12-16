import { verifiedJob } from '@/lib/job-proof';
import { getSupabaseAdmin } from '@/lib/supabase';
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (typeof body?.id !== 'string' || !verifiedJob(req, 'push:' + body.id))
    return new Response(null, { status: 401 });
  const db = getSupabaseAdmin();
  if (!db) return new Response(null, { status: 503 });
  const { data, error } = await db.rpc('claim_expo_delivery', {
    batch: body.id,
  });
  if (error || !data?.credential || !Array.isArray(data.messages))
    return new Response(null, { status: 409 });
  const provider = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    redirect: 'error',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + data.credential,
    },
    body: JSON.stringify(data.messages),
    signal: AbortSignal.timeout(10000),
  });
  if (!provider.ok)
    return Response.json(
      { error: 'Provider refused dispatch' },
      { status: provider.status },
    );
  const tickets = (await provider.json()).data;
  if (!Array.isArray(tickets)) return new Response(null, { status: 502 });
  const rows = tickets
    .filter((t) => t.status === 'ok' && typeof t.id === 'string')
    .map((t) => ({ ticket: t.id, batch: body.id }));
  if (rows.length) {
    const stored = await db.from('push_receipts').insert(rows);
    if (stored.error) return new Response(null, { status: 503 });
  }
  return Response.json({
    data: tickets.map((t: { status: string }) => ({
      status: t.status === 'ok' ? 'ok' : 'error',
    })),
  });
}
