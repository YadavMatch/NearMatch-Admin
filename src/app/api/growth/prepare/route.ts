import { verifiedJob } from '@/lib/job-proof';
import { indiaDay, prepareBrief } from '@/lib/cloud-brief';
export const maxDuration = 60;
export async function POST(req: Request) {
  if (!verifiedJob(req, 'growth:' + indiaDay())) return new Response(null, { status: 401 });
  const body = await req.json().catch(() => null);
  if (body?.date !== indiaDay()) return new Response(null, { status: 400 });
  try {
    return Response.json(await prepareBrief(body.date));
  } catch {
    return Response.json({ error: 'Preparation failed' }, { status: 503 });
  }
}
