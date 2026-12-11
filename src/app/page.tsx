import { redirect } from 'next/navigation';

import { PortalShell } from '@/components/portal-shell';
import { getOwnerSession } from '@/lib/auth';
import { loadPortalSnapshot } from '@/lib/portal-data';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const session = await getOwnerSession();
  if (!session.authorized) {
    redirect('/login');
  }

  const snapshot = await loadPortalSnapshot();
  return <PortalShell ownerEmail={session.email} snapshot={snapshot} />;
}
