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

async function log(actor: string, action: string) {
  await db.activityLog.create({ data: { actor, action } });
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

// ---------- updates (admin) ----------

export async function createUpdate(formData: FormData) {
  await requireRole('admin');
  const title = String(formData.get('title') ?? '').trim();
  const body = String(formData.get('body') ?? '').trim();
  if (!title || !body) return;
  await db.update.create({
    data: { title, body, pinned: formData.get('pinned') === 'on' },
  });
  await log('glenn', `Posted update "${title}"`);
  refresh();
}

export async function deleteUpdate(formData: FormData) {
  await requireRole('admin');
  await db.update.delete({ where: { id: String(formData.get('id')) } });
  refresh();
}

// ---------- deliverables (admin) ----------

const STATUSES = [
  'not_started',
  'in_progress',
  'waiting_christina',
  'waiting_glenn',
  'review_needed',
  'completed',
];

export async function setDeliverable(formData: FormData) {
  await requireRole('admin');
  const id = String(formData.get('id'));
  const status = String(formData.get('status'));
  if (!STATUSES.includes(status)) return;
  const prev = await db.deliverable.findUnique({ where: { id } });
  if (!prev) return;

  const due = String(formData.get('dueDate') ?? '').trim();
  const assignedTo = String(formData.get('assignedTo') ?? 'glenn');
  const dependsOnId = String(formData.get('dependsOnId') ?? '').trim() || null;

  await db.deliverable.update({
    where: { id },
    data: {
      status,
      note: String(formData.get('note') ?? '').trim(),
      internalNote: String(formData.get('internalNote') ?? '').trim(),
      assignedTo: ['glenn', 'christina', 'external'].includes(assignedTo) ? assignedTo : 'glenn',
      dueDate: due ? new Date(`${due}T12:00:00`) : null,
      dependsOnId: dependsOnId === id ? null : dependsOnId,
    },
  });
  if (prev.status !== status) {
    await log('glenn', `Status of "${prev.title}" → ${status.replace(/_/g, ' ')}`);
  }
  refresh();
}

export async function createDeliverable(formData: FormData) {
  await requireRole('admin');
  const title = String(formData.get('title') ?? '').trim();
  const phase = Number(formData.get('phase'));
  if (!title || !Number.isInteger(phase) || phase < 1 || phase > 5) return;
  const last = await db.deliverable.findFirst({
    where: { phase },
    orderBy: { sortOrder: 'desc' },
  });
  await db.deliverable.create({
    data: {
      phase,
      title,
      detail: String(formData.get('detail') ?? '').trim(),
      sortOrder: (last?.sortOrder ?? -1) + 1,
    },
  });
  await log('glenn', `Added deliverable "${title}" to Phase ${phase}`);
  refresh();
}

export async function deleteDeliverable(formData: FormData) {
  await requireRole('admin');
  const id = String(formData.get('id'));
  const d = await db.deliverable.findUnique({ where: { id } });
  if (!d) return;
  await db.deliverable.updateMany({ where: { dependsOnId: id }, data: { dependsOnId: null } });
  await db.deliverable.delete({ where: { id } });
  await log('glenn', `Removed deliverable "${d.title}"`);
  refresh();
}

// ---------- subtasks (admin) ----------

async function applySubtaskAutomation(deliverableId: string) {
  const [parent, subs] = await Promise.all([
    db.deliverable.findUnique({ where: { id: deliverableId } }),
    db.subtask.findMany({ where: { deliverableId } }),
  ]);
  if (!parent || subs.length === 0) return;
  const doneCount = subs.filter((s) => s.done).length;

  if (doneCount === subs.length && parent.status !== 'completed') {
    await db.deliverable.update({ where: { id: deliverableId }, data: { status: 'completed' } });
    await log('system', `"${parent.title}" auto-completed (all ${subs.length} subtasks done)`);
  } else if (doneCount < subs.length && parent.status === 'completed') {
    await db.deliverable.update({ where: { id: deliverableId }, data: { status: 'in_progress' } });
    await log('system', `"${parent.title}" reopened (subtask unchecked)`);
  } else if (doneCount > 0 && parent.status === 'not_started') {
    await db.deliverable.update({ where: { id: deliverableId }, data: { status: 'in_progress' } });
    await log('system', `"${parent.title}" auto-set to in progress`);
  }
}

export async function addSubtask(formData: FormData) {
  await requireRole('admin');
  const deliverableId = String(formData.get('deliverableId'));
  const title = String(formData.get('title') ?? '').trim();
  if (!title) return;
  const last = await db.subtask.findFirst({
    where: { deliverableId },
    orderBy: { sortOrder: 'desc' },
  });
  await db.subtask.create({
    data: { deliverableId, title, sortOrder: (last?.sortOrder ?? -1) + 1 },
  });
  refresh();
}

export async function toggleSubtask(formData: FormData) {
  await requireRole('admin');
  const id = String(formData.get('id'));
  const sub = await db.subtask.findUnique({ where: { id } });
  if (!sub) return;
  await db.subtask.update({ where: { id }, data: { done: !sub.done } });
  await applySubtaskAutomation(sub.deliverableId);
  refresh();
}

export async function deleteSubtask(formData: FormData) {
  await requireRole('admin');
  const sub = await db.subtask.findUnique({ where: { id: String(formData.get('id')) } });
  if (!sub) return;
  await db.subtask.delete({ where: { id: sub.id } });
  await applySubtaskAutomation(sub.deliverableId);
  refresh();
}

// ---------- tasks for Christina (admin) ----------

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
  await log('glenn', `Assigned task to Christina: "${title}"`);
  refresh();
}

export async function toggleTask(formData: FormData) {
  await requireRole('admin');
  const id = String(formData.get('id'));
  const task = await db.task.findUnique({ where: { id } });
  if (!task) return;
  await db.task.update({ where: { id }, data: { done: !task.done } });
  if (!task.done) await log('glenn', `Task completed: "${task.title}"`);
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
  const deliverableId = String(formData.get('deliverableId') ?? '').trim() || null;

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
      deliverableId,
    },
  });
  await log('glenn', `Uploaded document "${label}"`);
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
