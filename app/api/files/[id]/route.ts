import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { db } from '@/lib/db';
import { getRole } from '@/lib/auth';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  // middleware already gates this path; re-check defensively
  const role = await getRole();
  if (!role) return new NextResponse('Unauthorized', { status: 401 });

  const doc = await db.document.findUnique({ where: { id: params.id } });
  if (!doc) return new NextResponse('Not found', { status: 404 });

  const filePath = path.join(process.cwd(), 'uploads', path.basename(doc.filename));
  let bytes: Buffer;
  try {
    bytes = await fs.readFile(filePath);
  } catch {
    return new NextResponse('File missing', { status: 404 });
  }

  const safeName = doc.original.replace(/[^\w.\- ]/g, '_');
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${safeName}"`,
      'Content-Length': String(bytes.length),
    },
  });
}
