import { NextResponse } from 'next/server';

import { getOwnerSession } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase';

const CADENCE_SLOTS: Record<string, string[]> = {
  '4x_daily': ['09:30', '13:30', '18:30', '21:30'],
  '3x_daily': ['10:00', '16:30', '21:00'],
  '2x_daily': ['11:00', '20:30'],
  '1x_daily': ['19:30'],
  '3x_weekly': ['19:30'],
  one_time: ['19:00'],
};

export async function POST(req: Request) {
  const session = await getOwnerSession();
  if (!session.authorized) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const admin = getSupabaseAdmin();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!admin || !serviceKey) {
    return NextResponse.json(
      { error: 'SUPABASE_SERVICE_ROLE_KEY is required in .env.local to manage push campaigns.' },
      { status: 503 },
    );
  }

  const body = (await req.json().catch(() => null)) as
    | { action: 'add_template'; slotVibe: string; title: string; bodyText: string }
    | { action: 'toggle_template'; templateId: string; active: boolean }
    | {
        action: 'update_campaign';
        campaignId: string;
        cadence: string;
        audience: string;
        active: boolean;
      }
    | {
        action: 'send_now' | 'preview';
        audience: string;
        title?: string;
        bodyText?: string;
        campaignId?: string;
      }
    | null;

  if (!body) {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  if (body.action === 'add_template') {
    const title = body.title?.trim();
    const bodyText = body.bodyText?.trim();
    if (!title || !bodyText) {
      return NextResponse.json(
        { error: 'Both title and message body are required.' },
        { status: 400 },
      );
    }
    const { error } = await admin.from('push_templates').insert({
      slot_vibe: body.slotVibe || 'any',
      title: title.slice(0, 120),
      body: bodyText.slice(0, 240),
      active: true,
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'toggle_template') {
    const { error } = await admin
      .from('push_templates')
      .update({ active: Boolean(body.active) })
      .eq('id', body.templateId);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'update_campaign') {
    if (
      !Object.hasOwn(CADENCE_SLOTS, body.cadence) ||
      !['all', 'free', 'premium', 'inactive_3d'].includes(body.audience)
    )
      return NextResponse.json({ error: 'Invalid schedule' }, { status: 400 });
    const slots = CADENCE_SLOTS[body.cadence] ?? CADENCE_SLOTS['4x_daily'];
    const { error } = await admin
      .from('push_campaigns')
      .update({
        cadence: body.cadence,
        schedule_slots_ist: slots,
        audience: body.audience || 'all',
        active: body.cadence !== 'one_time' && Boolean(body.active),
      })
      .eq('id', body.campaignId);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'send_now' || body.action === 'preview') {
    if (!body.campaignId || !['all', 'free', 'premium', 'inactive_3d'].includes(body.audience)) {
      return NextResponse.json({ error: 'Select a valid audience.' }, { status: 400 });
    }
    if (body.action === 'send_now') {
      const { data, error } = await admin.rpc('send_manual_campaign', {
        manual_id: body.campaignId,
        segment: body.audience,
        custom_title: body.title?.trim() || null,
        custom_body: body.bodyText?.trim() || null,
      });
      if (error || !data?.queued)
        return NextResponse.json(
          {
            error:
              data?.reason === 'missing_expo_token'
                ? 'Expo push credential unavailable. No notification sent.'
                : 'Campaign not queued. Check recipients and settings.',
          },
          { status: 409 },
        );
      return NextResponse.json({ ok: true, result: data });
    }
    const secret = process.env.PUSH_DISPATCH_SECRET;
    if (!secret)
      return NextResponse.json({ error: 'Dispatch secret unavailable' }, { status: 503 });
    const { data, error } = await admin.functions.invoke('push-dispatcher', {
      headers: { 'x-dispatch-secret': secret },
      body: {
        mode: body.action,
        audience: body.audience,
        campaignId: body.campaignId,
        title: body.title?.trim(),
        body: body.bodyText?.trim(),
      },
    });
    if (error) {
      const info = await error.context?.json?.().catch(() => null);
      return NextResponse.json(
        { error: info?.error || 'Dispatcher unavailable' },
        { status: error.context?.status || 502 },
      );
    }
    return NextResponse.json({ ok: true, result: data });
  }

  return NextResponse.json({ error: 'Unsupported push action.' }, { status: 400 });
}
