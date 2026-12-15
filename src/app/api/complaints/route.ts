import { NextResponse } from 'next/server';

import { getOwnerSession } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase';

export async function POST(req: Request) {
  const session = await getOwnerSession();
  if (!session.authorized) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: 'SUPABASE_SERVICE_ROLE_KEY is not configured on the server.' },
      { status: 503 },
    );
  }

  const body = (await req.json().catch(() => null)) as {
    action?: 'claim' | 'actioned' | 'dismissed';
    reportId?: string;
  } | null;

  if (!body?.reportId || !body?.action) {
    return NextResponse.json({ error: 'Missing reportId or action.' }, { status: 400 });
  }

  if (body.action === 'claim') {
    const { data, error } = await admin.rpc('claim_report', {
      target: body.reportId,
      moderator: session.userId,
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data?.length)
      return NextResponse.json(
        { error: 'This report has changed. Refresh the queue.' },
        { status: 409 },
      );
    return NextResponse.json({ ok: true, result: data });
  }

  if (body.action === 'actioned' || body.action === 'dismissed') {
    const { data, error } = await admin.rpc('resolve_report', {
      target: body.reportId,
      outcome: body.action,
      moderator: session.userId,
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data?.length)
      return NextResponse.json(
        { error: 'This report has changed. Refresh the queue.' },
        { status: 409 },
      );
    return NextResponse.json({ ok: true, result: data });
  }

  return NextResponse.json({ error: 'Unsupported moderation action.' }, { status: 400 });
}
