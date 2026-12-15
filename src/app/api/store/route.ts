import { getOwnerSession } from '@/lib/auth';
import { appleAction } from '@/lib/appstore';
import { syncSales } from '@/lib/sales';
export const maxDuration = 60;
export async function GET(req: Request) {
  if (!(await getOwnerSession()).authorized)
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    return Response.json(
      new URL(req.url).searchParams.has('builds') ? await appleAction() : await syncSales(),
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Unavailable' },
      { status: 502 },
    );
  }
}
export async function POST(req: Request) {
  if (!(await getOwnerSession()).authorized)
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const b = await req.json().catch(() => null);
  if (
    typeof b?.id !== 'string' ||
    typeof b.reply !== 'string' ||
    !b.reply.trim() ||
    b.reply.length > 5970
  )
    return Response.json({ error: 'Check the reply and review.' }, { status: 400 });
  try {
    return Response.json(await appleAction(b.id, b.reply.trim()));
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : 'Reply failed' },
      { status: 502 },
    );
  }
}
