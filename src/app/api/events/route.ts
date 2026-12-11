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

  const body = (await req.json().catch(() => null)) as
    | { action: 'resolve'; eventId: string }
    | {
        action: 'log';
        severity: 'error' | 'warning' | 'info';
        source: 'mobile' | 'admin' | 'supabase' | 'appstore' | 'eas' | 'security';
        title: string;
        details?: string;
      }
    | null;

  if (!body) {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  if (body.action === 'resolve') {
    if (!body.eventId) {
      return NextResponse.json({ error: 'Missing eventId.' }, { status: 400 });
    }
    const { error } = await admin
      .from('system_events')
      .update({
        resolved: true,
        resolved_by: session.email,
        resolved_at: new Date().toISOString(),
      })
      .eq('id', body.eventId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'log') {
    const title = body.title?.trim();
    if (!title) {
      return NextResponse.json({ error: 'Missing event title.' }, { status: 400 });
    }
    const { error } = await admin.from('system_events').insert({
      severity: body.severity,
      source: body.source,
      title: title.slice(0, 160),
      details: (body.details ?? '').trim().slice(0, 1000),
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
}
