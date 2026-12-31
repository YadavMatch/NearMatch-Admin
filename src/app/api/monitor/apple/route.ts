import { appleReviewStatus } from '@/lib/appstore';
import { verifiedJob } from '@/lib/job-proof';
import { getSupabaseAdmin } from '@/lib/supabase';

export async function POST(req: Request) {
  if (!verifiedJob(req, 'apple-review-130')) return new Response(null, { status: 401 });
  try {
    const db = getSupabaseAdmin();
    if (!db) throw Error();
    const { error } = await db.rpc('record_apple_review', await appleReviewStatus());
    if (!error) return new Response(null, { status: 204 });
  } catch {
    // The independent database watchdog retries without exposing provider errors.
  }
  return new Response(null, { status: 503 });
}
