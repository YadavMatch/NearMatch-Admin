import { NextResponse } from 'next/server';

import {
  getTotpSetupState,
  SESSION_COOKIE_NAME,
  verifyTotpAndCreateSessionToken,
} from '@/lib/totp';

export const dynamic = 'force-dynamic';

export async function GET() {
  const state = await getTotpSetupState();
  return NextResponse.json(state);
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    email?: string;
    code?: string;
  } | null;

  if (!body?.email || !body?.code) {
    return NextResponse.json(
      { error: 'Enter your owner email and 6-digit authenticator code.' },
      { status: 400 },
    );
  }

  const result = verifyTotpAndCreateSessionToken(body.email, body.code);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 401 });
  }

  const res = NextResponse.json({
    ok: true,
    newlyEnrolled: result.newlyEnrolled,
  });

  res.cookies.set(SESSION_COOKIE_NAME, result.token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 12 * 60 * 60,
  });

  return res;
}
