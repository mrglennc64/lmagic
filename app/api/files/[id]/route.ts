import { NextRequest, NextResponse } from 'next/server';
import { createReadStream } from 'fs';
import { stat } from 'fs/promises';
import { Readable } from 'stream';
import path from 'path';
import { db } from '@/lib/db';
import { getRole } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  // middleware already gates this path; re-check defensively
  const role = await getRole();
  if (!role) return new NextResponse('Unauthorized', { status: 401 });

  const doc = await db.document.findUnique({ where: { id: params.id } });
  if (!doc) return new NextResponse('Not found', { status: 404 });

  const filePath = path.join(process.cwd(), 'uploads', path.basename(doc.filename));
  let size: number;
  try {
    size = (await stat(filePath)).size;
  } catch {
    return new NextResponse('File missing', { status: 404 });
  }

  // Stream from disk — video files are far too large to buffer in memory.
  const stream = Readable.toWeb(createReadStream(filePath)) as ReadableStream;

  const safeName = doc.original.replace(/[^\w.\- ]/g, '_');
  return new NextResponse(stream, {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${safeName}"`,
      'Content-Length': String(size),
    },
  });
}
