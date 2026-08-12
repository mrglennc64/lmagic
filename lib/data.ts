import { db } from './db';
import { HIDDEN_PHASES } from './phases';
import type { PortalData } from '@/components/PortalClient';

export async function loadPortalData(role: 'client' | 'admin'): Promise<PortalData> {
  // The client never receives deliverables from a hidden phase, so hidden work
  // cannot leak through counts, progress bars, or the weekly checkpoint.
  const hideFromClient = role !== 'admin' && HIDDEN_PHASES.length > 0;

  const [updates, deliverables, tasks, documents, activity] = await Promise.all([
    db.update.findMany({ orderBy: [{ pinned: 'desc' }, { createdAt: 'desc' }] }),
    db.deliverable.findMany({
      where: hideFromClient ? { phase: { notIn: HIDDEN_PHASES } } : {},
      orderBy: [{ phase: 'asc' }, { sortOrder: 'asc' }],
      include: {
        subtasks: { orderBy: { sortOrder: 'asc' } },
        dependsOn: { select: { title: true, status: true } },
        documents: { select: { id: true, label: true } },
      },
    }),
    db.task.findMany({ orderBy: [{ done: 'asc' }, { dueDate: 'asc' }, { createdAt: 'asc' }] }),
    db.document.findMany({
      where: hideFromClient
        ? { OR: [{ deliverableId: null }, { deliverable: { phase: { notIn: HIDDEN_PHASES } } }] }
        : {},
      orderBy: { uploadedAt: 'desc' },
      include: { deliverable: { select: { title: true } } },
    }),
    role === 'admin'
      ? db.activityLog.findMany({ orderBy: { createdAt: 'desc' }, take: 60 })
      : Promise.resolve([]),
  ]);

  return {
    deliverables: deliverables.map((d) => ({
      id: d.id,
      phase: d.phase,
      title: d.title,
      detail: d.detail,
      status: d.status,
      note: d.note,
      internalNote: role === 'admin' ? d.internalNote : '',
      assignedTo: d.assignedTo,
      dueDate: d.dueDate ? d.dueDate.toISOString() : null,
      updatedAt: d.updatedAt.toISOString(),
      dependsOnId: d.dependsOnId,
      dependsOnTitle: d.dependsOn?.title ?? null,
      dependsOnDone: d.dependsOn ? d.dependsOn.status === 'completed' : true,
      subtasks: d.subtasks.map((s) => ({ id: s.id, title: s.title, done: s.done })),
      attachments: d.documents.map((doc) => ({ id: doc.id, label: doc.label })),
    })),
    updates: updates.map((u) => ({
      id: u.id,
      title: u.title,
      body: u.body,
      pinned: u.pinned,
      createdAt: u.createdAt.toISOString(),
    })),
    tasks: tasks.map((t) => ({
      id: t.id,
      title: t.title,
      note: t.note,
      dueDate: t.dueDate ? t.dueDate.toISOString() : null,
      done: t.done,
    })),
    documents: documents.map((doc) => ({
      id: doc.id,
      label: doc.label,
      original: doc.original,
      size: Number(doc.size), // BigInt in the DB — serialize for the client
      uploadedAt: doc.uploadedAt.toISOString(),
      uploadedBy: doc.uploadedBy,
      deliverableTitle: doc.deliverable?.title ?? null,
    })),
    activity: activity.map((a) => ({
      id: a.id,
      actor: a.actor,
      action: a.action,
      createdAt: a.createdAt.toISOString(),
    })),
  };
}
