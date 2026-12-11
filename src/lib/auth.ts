import { cookies } from 'next/headers';

import { getSupabaseServerClient } from '@/lib/supabase';
import { ADMIN_OWNER_EMAIL, SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/totp';

export { ADMIN_OWNER_EMAIL };

export type OwnerSessionResult =
  | { authorized: true; userId: string; email: string; method: 'totp' | 'supabase' }
  | { authorized: false; reason: 'not_configured' | 'unauthenticated' | 'forbidden'; email?: string };

/**
 * Verifies the current request belongs to the designated NearMatch owner account.
 * Accepts either our TOTP-verified HttpOnly HMAC session cookie (primary) or
 * a verified Supabase Auth session matching ADMIN_OWNER_EMAIL.
 */
export async function getOwnerSession(): Promise<OwnerSessionResult> {
  const cookieStore = await cookies();
  const totpCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const totpCheck = verifySessionToken(totpCookie);
  if (totpCheck.valid) {
    return {
      authorized: true,
      userId: '00000000-0000-0000-0000-000000000001',
      email: totpCheck.email,
      method: 'totp',
    };
  }

  const client = await getSupabaseServerClient();
  if (!client) {
    return { authorized: false, reason: 'unauthenticated' };
  }

  const {
    data: { user },
    error,
  } = await client.auth.getUser();

  if (error || !user || !user.email) {
    return { authorized: false, reason: 'unauthenticated' };
  }

  if (user.email.toLowerCase() !== ADMIN_OWNER_EMAIL) {
    return { authorized: false, reason: 'forbidden', email: user.email };
  }

  return {
    authorized: true,
    userId: user.id,
    email: user.email.toLowerCase(),
    method: 'supabase',
  };
}
