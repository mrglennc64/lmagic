import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { db } from '@/lib/db';
import { getRole } from '@/lib/auth';

// Chunked upload endpoint for large files (video). The browser slices the file
// and POSTs sequential chunks; we append to a temp file and finalize into
// uploads/ when the last byte arrives. Server actions can't take GB-sized
// bodies, so this lives in a route handler.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UPLOAD_DIR = path.join(process.cwd(), 'uploads');
const TMP_DIR = path.join(UPLOAD_DIR, 'tmp');
const MAX_CHUNK = 32 * 1024 * 1024; // client sends 20 MB; headroom
const MAX_FILE = 20 * 1024 * 1024 * 1024; // 20 GB per file
const STALE_MS = 24 * 60 * 60 * 1000;

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: NextRequest) {
  const role = await getRole();
  if (!role) return bad('Unauthorized', 401);

  const sp = req.nextUrl.searchParams;
  const id = sp.get('id') ?? '';
  const name = (sp.get('name') ?? '').slice(0, 200).trim();
  const size = Number(sp.get('size'));
  const offset = Number(sp.get('offset'));

  if (!/^[a-f0-9]{16,64}$/.test(id)) return bad('Bad upload id');
  if (!name) return bad('Missing filename');
  if (!Number.isInteger(size) || size <= 0 || size > MAX_FILE) return bad('Bad file size');
  if (!Number.isInteger(offset) || offset < 0 || offset >= size) return bad('Bad offset');

  const chunk = Buffer.from(await req.arrayBuffer());
  if (chunk.length === 0 || chunk.length > MAX_CHUNK) return bad('Bad chunk size');
  if (offset + chunk.length > size) return bad('Chunk overruns declared size');

  await fs.mkdir(TMP_DIR, { recursive: true });
  const part = path.join(TMP_DIR, `${id}.part`);
  let current = await fs.stat(part).then((s) => s.size).catch(() => 0);

  if (offset === 0 && current > 0) {
    // fresh start of an id we've seen (retry after failure) — discard old bytes
    await fs.rm(part, { force: true });
    current = 0;
  }
  if (current === offset + chunk.length) {
    // duplicate retry of a chunk that already landed — idempotent success
    return NextResponse.json({ received: current });
  }
  if (current !== offset) {
    // client and server disagree — tell the client where we actually are
    return NextResponse.json({ error: 'Offset mismatch', received: current }, { status: 409 });
  }

  await fs.appendFile(part, chunk);
  current += chunk.length;

  if (current < size) return NextResponse.json({ received: current });

  // ---- final chunk: move into uploads/ and record it ----
  const ext = path.extname(name).slice(0, 12);
  const stored = `${crypto.randomBytes(12).toString('hex')}${ext}`;
  await fs.rename(part, path.join(UPLOAD_DIR, stored));

  const uploadedBy = role === 'admin' ? 'glenn' : 'christina';
  const doc = await db.document.create({
    data: {
      label: name,
      filename: stored,
      original: path.basename(name),
      size,
      uploadedBy,
    },
  });
  await db.activityLog.create({
    data: { actor: uploadedBy, action: `Uploaded file "${name}" (${fmtBytes(size)})` },
  });

  cleanupStaleParts().catch(() => {});
  return NextResponse.json({ received: current, done: true, id: doc.id });
}

function fmtBytes(n: number) {
  if (n >= 1073741824) return `${(n / 1073741824).toFixed(2)} GB`;
  if (n >= 1048576) return `${(n / 1048576).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

async function cleanupStaleParts() {
  const entries = await fs.readdir(TMP_DIR).catch(() => [] as string[]);
  const cutoff = Date.now() - STALE_MS;
  for (const f of entries) {
    if (!f.endsWith('.part')) continue;
    const p = path.join(TMP_DIR, f);
    const st = await fs.stat(p).catch(() => null);
    if (st && st.mtimeMs < cutoff) await fs.rm(p, { force: true }).catch(() => {});
  }
}
