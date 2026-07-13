import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getRole } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function senderFor(role: 'client' | 'admin') {
  return role === 'admin' ? 'glenn' : 'christina';
}

export async function GET() {
  const role = await getRole();
  if (!role) return new NextResponse('Unauthorized', { status: 401 });
  const me = senderFor(role);
  const other = me === 'glenn' ? 'christina' : 'glenn';

  const messages = await db.message.findMany({ orderBy: { createdAt: 'asc' } });
  await db.message.updateMany({
    where: { sender: other, readAt: null },
    data: { readAt: new Date() },
  });

  return NextResponse.json({
    messages: messages.map((m) => ({
      id: m.id,
      sender: m.sender,
      body: m.body,
      tag: m.tag,
      createdAt: m.createdAt.toISOString(),
      readAt: m.readAt ? m.readAt.toISOString() : null,
      mine: m.sender === me,
    })),
  });
}

export async function POST(req: NextRequest) {
  const role = await getRole();
  if (!role) return new NextResponse('Unauthorized', { status: 401 });
  const data = await req.json().catch(() => null);
  const body = String(data?.body ?? '').trim().slice(0, 5000);
  const tag = String(data?.tag ?? '').trim().slice(0, 120);
  if (!body) return new NextResponse('Empty message', { status: 400 });
  await db.message.create({ data: { sender: senderFor(role), body, tag } });
  return NextResponse.json({ ok: true });
}
