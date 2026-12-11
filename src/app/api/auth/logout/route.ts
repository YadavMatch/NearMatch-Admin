import { NextResponse } from 'next/server';

import { getSupabaseServerClient } from '@/lib/supabase';
import { SESSION_COOKIE_NAME } from '@/lib/totp';

export async function POST() {
  const client = await getSupabaseServerClient();
  if (client) {
    await client.auth.signOut().catch(() => {});
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return res;
}
