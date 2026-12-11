import { NextResponse } from 'next/server';

import { getOwnerSession } from '@/lib/auth';
import { runSuperSecurityAudit } from '@/lib/security-agent';

export async function POST() {
  const session = await getOwnerSession();
  if (!session.authorized) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const report = await runSuperSecurityAudit(session.email);
  return NextResponse.json({ ok: true, report });
}
