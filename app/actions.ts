'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { db } from '@/lib/db';
import { endSession, getRole, matchPasscode, requireRole, startSession } from '@/lib/auth';

const UPLOAD_DIR = path.join(process.cwd(), 'uploads');

function refresh() {
  revalidatePath('/portal');
  revalidatePath('/admin');
}

// ---------- auth ----------

export async function login(formData: FormData) {
  const passcode = String(formData.get('passcode') ?? '');
  const role = matchPasscode(passcode);
  if (!role) redirect('/?error=1');
  await startSession(role);
  redirect(role === 'admin' ? '/admin' : '/portal');
}

export async function logout() {
  endSession();
  redirect('/');
}

// ---------- messages (both roles) ----------

export async function sendMessage(formData: FormData) {
  const role = await getRole();
  if (!role) redirect('/');
  const body = String(formData.get('body') ?? '').trim();
  if (!body) return;
  await db.message.create({
    data: { sender: role === 'admin' ? 'glenn' : 'christina', body },
  });
  refresh();
}

// ---------- updates (admin) ----------

export async function createUpdate(formData: FormData) {
  await requireRole('admin');
  const title = String(formData.get('title') ?? '').trim();
  const body = String(formData.get('body') ?? '').trim();
  if (!title || !body) return;
  await db.update.create({
    data: { title, body, pinned: formData.get('pinned') === 'on' },
  });
  refresh();
}

export async function deleteUpdate(formData: FormData) {
  await requireRole('admin');
  await db.update.delete({ where: { id: String(formData.get('id')) } });
  refresh();
}

// ---------- deliverables (admin) ----------

const STATUSES = ['not_started', 'in_progress', 'in_review', 'done'];

export async function setDeliverable(formData: FormData) {
  await requireRole('admin');
  const id = String(formData.get('id'));
  const status = String(formData.get('status'));
  if (!STATUSES.includes(status)) return;
  await db.deliverable.update({
    where: { id },
    data: { status, note: String(formData.get('note') ?? '').trim() },
  });
  refresh();
}

// ---------- tasks (admin) ----------

export async function createTask(formData: FormData) {
  await requireRole('admin');
  const title = String(formData.get('title') ?? '').trim();
  if (!title) return;
  const due = String(formData.get('dueDate') ?? '').trim();
  await db.task.create({
    data: {
      title,
      note: String(formData.get('note') ?? '').trim(),
      dueDate: due ? new Date(`${due}T12:00:00`) : null,
    },
  });
  refresh();
}

export async function toggleTask(formData: FormData) {
  await requireRole('admin');
  const id = String(formData.get('id'));
  const task = await db.task.findUnique({ where: { id } });
  if (!task) return;
  await db.task.update({ where: { id }, data: { done: !task.done } });
  refresh();
}

export async function deleteTask(formData: FormData) {
  await requireRole('admin');
  await db.task.delete({ where: { id: String(formData.get('id')) } });
  refresh();
}

// ---------- documents (admin) ----------

export async function uploadDocument(formData: FormData) {
  await requireRole('admin');
  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) return;
  const label = String(formData.get('label') ?? '').trim() || file.name;

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const ext = path.extname(file.name).slice(0, 12);
  const stored = `${crypto.randomBytes(12).toString('hex')}${ext}`;
  const bytes = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(path.join(UPLOAD_DIR, stored), bytes);

  await db.document.create({
    data: {
      label,
      filename: stored,
      original: path.basename(file.name),
      size: file.size,
    },
  });
  refresh();
}

export async function deleteDocument(formData: FormData) {
  await requireRole('admin');
  const id = String(formData.get('id'));
  const doc = await db.document.findUnique({ where: { id } });
  if (!doc) return;
  await db.document.delete({ where: { id } });
  await fs.unlink(path.join(UPLOAD_DIR, doc.filename)).catch(() => {});
  refresh();
}
