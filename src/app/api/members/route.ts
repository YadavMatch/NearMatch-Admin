import { getOwnerSession } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase';
const fail = (error: string, status = 400) => Response.json({ error }, { status });
export async function GET(req: Request) {
  const owner = await getOwnerSession();
  if (!owner.authorized) return fail('Unauthorized', 401);
  const db = getSupabaseAdmin();
  if (!db) return fail('Unavailable', 503);
  const start = Math.max(0, Number(new URL(req.url).searchParams.get('page')) || 0) * 30;
  const history = await db
    .from('admin_actions')
    .select('created_at,subject,action,reason')
    .order('created_at', { ascending: false })
    .range(start, start + 29);
  if (history.error) return fail('History unavailable', 503);
  return Response.json(history.data, { headers: { 'Cache-Control': 'private,no-store' } });
}
export async function POST(req: Request) {
  const owner = await getOwnerSession();
  if (!owner.authorized) return fail('Unauthorized', 401);
  const db = getSupabaseAdmin();
  if (!db) return fail('Unavailable', 503);
  const b = await req.json().catch(() => null);
  if (
    !b ||
    !['suspend', 'ban', 'restore', 'delete'].includes(b.action) ||
    typeof b.id !== 'string' ||
    !/^[0-9a-f-]{36}$/i.test(b.id) ||
    typeof b.reason !== 'string' ||
    !b.reason.trim() ||
    b.confirm !== b.action + ' ' + b.id.slice(0, 8)
  )
    return fail('Check member, reason and confirmation.');
  const {
    data: { user },
    error,
  } = await db.auth.admin.getUserById(b.id);
  if (
    error ||
    !user ||
    user.email?.toLowerCase() === owner.email.toLowerCase() ||
    user.id === owner.userId
  )
    return fail('Unavailable or protected account', 403);
  const log = async (action: string) =>
    db
      .from('admin_actions')
      .insert({
        subject: user.id,
        actor: owner.email,
        action,
        reason: b.reason.trim().slice(0, 250),
      });
  if ((await log('Requested ' + b.action)).error) return fail('Audit log unavailable', 503);
  if (b.action === 'delete') {
    const bucket = db.storage.from('profile-photos');
    const files = await bucket.list(user.id, { limit: 1000 });
    if (files.error || files.data.length === 1000 || files.data.some((f) => !f.id))
      return fail('Check profile storage before deleting', 409);
    if (
      files.data.length &&
      (await bucket.remove(files.data.map((f) => user.id + '/' + f.name))).error
    )
      return fail('Photo removal failed', 502);
    const result = await db.auth.admin.deleteUser(user.id);
    if (result.error) return fail('Account deletion failed. Check storage and dependencies.', 502);
  } else {
    const duration = b.action === 'restore' ? 'none' : b.action === 'ban' ? '876000h' : '168h';
    const result = await db.auth.admin.updateUserById(user.id, { ban_duration: duration });
    if (result.error) return fail('Could not change sign-in status', 502);
  }
  if ((await log(b.action)).error)
    return fail('Action completed, but final audit record failed. Refresh before retrying.', 500);
  return Response.json({ ok: true });
}
