import { requireRole } from '@/lib/auth';
import { loadPortalData } from '@/lib/data';
import { PortalClient } from '@/components/PortalClient';

export const dynamic = 'force-dynamic';

export default async function Admin() {
  await requireRole('admin');
  const data = await loadPortalData();
  return (
    <PortalClient
      role="admin"
      data={data}
      phone={process.env.NEXT_PUBLIC_PHONE ?? ''}
      email={process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? ''}
    />
  );
}
