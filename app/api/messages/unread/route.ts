import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getRole } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const role = await getRole();
  if (!role) return new NextResponse('Unauthorized', { status: 401 });
  const other = role === 'admin' ? 'christina' : 'glenn';
  const unread = await db.message.count({ where: { sender: other, readAt: null } });
  return NextResponse.json({ unread });
}
