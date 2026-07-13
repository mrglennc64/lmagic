import { requireRole } from '@/lib/auth';
import { loadPortalData } from '@/lib/data';
import { PortalClient } from '@/components/PortalClient';

export const dynamic = 'force-dynamic';

export default async function Portal() {
  await requireRole('client');
  const data = await loadPortalData('client');
  return (
    <PortalClient
      role="client"
      data={data}
      phone={process.env.CONTACT_PHONE ?? ''}
      email={process.env.CONTACT_EMAIL ?? ''}
    />
  );
}
