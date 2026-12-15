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
    welcomeHeadline?: string;
    welcomeTagline?: string;
    announcementBanner?: string;
    announcementActive?: boolean;
    dailyLikeCap?: number;
    maintenanceMode?: boolean;
    maintenanceMessage?: string;
    minSupportedVersion?: string;
    changeSummary?: string;
    updatedAt?: string;
    rollbackId?: string;
  } | null;

  if (!body) {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const summary = body.changeSummary?.trim();
  if (!summary) {
    return NextResponse.json(
      { error: 'Add a short change summary so your release history stays clear.' },
      { status: 400 },
    );
  }

  const { data: currentRow, error: readErr } = await admin
    .from('app_config')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (readErr) {
    return NextResponse.json(
      {
        error:
          'app_config table is not applied yet. Run supabase/0017_admin_portal_tables.sql in your Supabase SQL Editor first.',
      },
      { status: 409 },
    );
  }

  const dailyLikeCap = Math.min(100, Math.max(1, Number(body.dailyLikeCap ?? 6)));
  const nextRow = {
    id: 1,
    welcome_headline: (body.welcomeHeadline ?? 'NearMatch').trim().slice(0, 80),
    welcome_tagline: (body.welcomeTagline ?? '').trim().slice(0, 160),
    announcement_banner: (body.announcementBanner ?? '').trim().slice(0, 240),
    announcement_active: Boolean(body.announcementActive),
    daily_like_cap: dailyLikeCap,
    maintenance_mode: Boolean(body.maintenanceMode),
    maintenance_message: (body.maintenanceMessage ?? '').trim().slice(0, 240),
    min_supported_version: (body.minSupportedVersion ?? '1.0.0').trim().slice(0, 20),
    updated_by: session.email,
    updated_at: new Date().toISOString(),
  };

  let payload: Record<string, unknown> = nextRow;
  if (body.rollbackId) {
    const { data } = await admin
      .from('app_config_history')
      .select('previous_config')
      .eq('id', body.rollbackId)
      .single();
    if (!data?.previous_config?.id)
      return NextResponse.json({ error: 'Previous config unavailable' }, { status: 404 });
    payload = data.previous_config;
  }
  const { data, error } = await admin.rpc('admin_publish_config', {
    payload,
    summary: summary.slice(0, 240),
    actor: session.email,
    expected: body.updatedAt || currentRow?.updated_at,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 409 });
  return NextResponse.json({ ok: true, config: data });
}
