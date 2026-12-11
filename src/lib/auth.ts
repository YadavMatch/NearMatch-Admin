import { getSupabaseServerClient } from '@/lib/supabase';

export const ADMIN_OWNER_EMAIL = (
  process.env.ADMIN_OWNER_EMAIL?.trim() || 'getsupport@nearmatch.in'
).toLowerCase();

export type OwnerSessionResult =
  | { authorized: true; userId: string; email: string }
  | { authorized: false; reason: 'not_configured' | 'unauthenticated' | 'forbidden'; email?: string };

/**
 * Verifies the current request belongs to the designated NearMatch owner account.
 */
export async function getOwnerSession(): Promise<OwnerSessionResult> {
  const client = await getSupabaseServerClient();
  if (!client) {
    return { authorized: false, reason: 'not_configured' };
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
  };
}
