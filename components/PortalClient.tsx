'use client';

import { HIDDEN_PHASES } from '@/lib/phases';
import { useEffect, useMemo, useState } from 'react';
import {
  addSubtask,
  createDeliverable,
  createTask,
  createUpdate,
  deleteDeliverable,
  deleteDocument,
  deleteSubtask,
  deleteTask,
  deleteUpdate,
  logout,
  setDeliverable,
  toggleSubtask,
  toggleTask,
  uploadDocument,
} from '@/app/actions';
import { VideoUploader } from '@/components/VideoUploader';

// ---------- types (serialized from the server page) ----------

type Subtask = { id: string; title: string; done: boolean };
type Attachment = { id: string; label: string };
type Deliverable = {
  id: string;
  phase: number;
  title: string;
  detail: string;
  status: string;
  note: string;
  internalNote: string;
  assignedTo: string;
  dueDate: string | null;
  updatedAt: string;
  dependsOnId: string | null;
  dependsOnTitle: string | null;
  dependsOnDone: boolean;
  subtasks: Subtask[];
  attachments: Attachment[];
};
type Update = { id: string; title: string; body: string; pinned: boolean; createdAt: string };
type Task = { id: string; title: string; note: string; dueDate: string | null; done: boolean };
type Doc = {
  id: string;
  label: string;
  original: string;
  size: number;
  uploadedAt: string;
  uploadedBy: string;
  deliverableTitle: string | null;
};
type Activity = { id: string; actor: string; action: string; createdAt: string };
type Msg = {
  id: string;
  sender: string;
  body: string;
  tag: string;
  createdAt: string;
  readAt: string | null;
  mine: boolean;
};

export type PortalData = {
  deliverables: Deliverable[];
  updates: Update[];
  tasks: Task[];
  documents: Doc[];
  activity: Activity[];
};

// ---------- constants ----------

export const PHASES: Record<number, string> = {
  1: 'Production Package',
  2: 'Content Engine',
  3: 'Course Build',
  4: 'Outreach & PR',
  5: 'Quarterly Review',
  6: 'Power Goals LIVE',
};

const STATUS: Record<string, { label: string; bar: string; pill: string; dot: string }> = {
  not_started: {
    label: 'Not Started',
    bar: 'bg-gray-300',
    pill: 'bg-gray-500/10 text-gray-500 border border-gray-400/30',
    dot: 'bg-gray-400',
  },
  in_progress: {
    label: 'In Progress',
    bar: 'bg-yellow-500',
    pill: 'bg-yellow-500/20 text-yellow-700 border border-yellow-500/30',
    dot: 'bg-yellow-500',
  },
  waiting_christina: {
    label: 'Waiting on Christina',
    bar: 'bg-orange-500',
    pill: 'bg-orange-500/20 text-orange-700 border border-orange-500/30',
    dot: 'bg-orange-500',
  },
  waiting_glenn: {
    label: 'Waiting on Glenn',
    bar: 'bg-blue-500',
    pill: 'bg-blue-500/20 text-blue-700 border border-blue-500/30',
    dot: 'bg-blue-500',
  },
  review_needed: {
    label: 'Review Needed',
    bar: 'bg-purple-500',
    pill: 'bg-purple-500/20 text-purple-700 border border-purple-500/30',
    dot: 'bg-purple-500',
  },
  completed: {
    label: 'Completed',
    bar: 'bg-green-500',
    pill: 'bg-green-500/20 text-green-700 border border-green-500/30',
    dot: 'bg-green-500',
  },
};

const ASSIGNEES: Record<string, string> = {
  glenn: 'Glenn',
  christina: 'Christina',
  external: 'External',
};

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

const fmtBytes = (n: number) =>
  n >= 1073741824
    ? `${(n / 1073741824).toFixed(2)} GB`
    : n >= 1048576
      ? `${(n / 1048576).toFixed(1)} MB`
      : n >= 1024
        ? `${Math.round(n / 1024)} KB`
        : `${n} B`;

const dateInputValue = (iso: string | null) => (iso ? iso.slice(0, 10) : '');

const ICONS: Record<string, string> = {
  dashboard: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
  deliverables: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
  checkpoint: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
  updates: 'M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z',
  tasks: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-1 7l-3 3-1.5-1.5',
  documents: 'M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z',
  uploads: 'M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12',
  'secure-message':
    'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z',
  contact: 'M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z',
  activity: 'M13 10V3L4 14h7v7l9-11h-7z',
};

// ---------- small shared bits ----------

function ProgressBar({ pct, className = '' }: { pct: number; className?: string }) {
  return (
    <div className={`h-2 rounded-full bg-black/10 overflow-hidden ${className}`}>
      <div
        className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-green-500' : 'bg-[#1d3557]'}`}
        style={{ width: `${Math.min(100, pct)}%` }}
      />
    </div>
  );
}

// ---------- component ----------

export function PortalClient({
  role,
  data,
  phone,
  email,
}: {
  role: 'client' | 'admin';
  data: PortalData;
  phone: string;
  email: string;
}) {
  const isAdmin = role === 'admin';
  const [activeSection, setActiveSection] = useState('dashboard');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortByDue, setSortByDue] = useState(false);

  // --- secure messaging (polling, same pattern as TrapLawPro) ---
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [msgInput, setMsgInput] = useState('');
  const [msgTag, setMsgTag] = useState('');
  const [msgSending, setMsgSending] = useState(false);
  const [msgUnread, setMsgUnread] = useState(0);

  const loadUnread = async () => {
    try {
      const r = await fetch('/api/messages/unread');
      if (r.ok) setMsgUnread((await r.json()).unread || 0);
    } catch {}
  };
  const loadMessages = async () => {
    try {
      const r = await fetch('/api/messages');
      if (r.ok) {
        setMsgs((await r.json()).messages || []);
        setMsgUnread(0);
      }
    } catch {}
  };
  const sendMessage = async () => {
    const text = msgInput.trim();
    if (!text) return;
    setMsgSending(true);
    try {
      const r = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: text, tag: msgTag }),
      });
      if (r.ok) {
        setMsgInput('');
        setMsgTag('');
        await loadMessages();
      }
    } finally {
      setMsgSending(false);
    }
  };

  useEffect(() => {
    loadUnread();
    const t = setInterval(loadUnread, 12000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (activeSection !== 'secure-message') return;
    loadMessages();
    const t = setInterval(loadMessages, 5000);
    return () => clearInterval(t);
  }, [activeSection]);

  // --- derived stats ---
  const all = data.deliverables;
  const byPhase = (p: number) => all.filter((d) => d.phase === p);
  const phasesWithContent = Object.keys(PHASES)
    .map(Number)
    .filter((p) => byPhase(p).length > 0 || isAdmin);
  const completedCount = all.filter((d) => d.status === 'completed').length;
  const overallPct = all.length ? Math.round((completedCount / all.length) * 100) : 0;
  const phasePct = (p: number) => {
    const items = byPhase(p);
    return items.length
      ? Math.round((items.filter((d) => d.status === 'completed').length / items.length) * 100)
      : 0;
  };
  const inProgress = all.filter((d) => d.status === 'in_progress').length;
  const waitingChristina = all.filter((d) => d.status === 'waiting_christina').length;
  const reviewNeeded = all.filter((d) => d.status === 'review_needed').length;
  const openTasks = data.tasks.filter((t) => !t.done).length;

  const now = Date.now();
  const weekAgo = now - 7 * 86400000;
  const checkpoint = {
    completed: all.filter(
      (d) => d.status === 'completed' && new Date(d.updatedAt).getTime() >= weekAgo
    ),
    pending: all.filter((d) => ['in_progress', 'review_needed'].includes(d.status)),
    blocked: all.filter((d) => d.status.startsWith('waiting_')),
    next: all
      .filter((d) => d.status === 'not_started')
      .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'))
      .slice(0, 5),
  };

  const filtered = useMemo(() => {
    let items = all;
    if (statusFilter !== 'all') items = items.filter((d) => d.status === statusFilter);
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      items = items.filter(
        (d) => d.title.toLowerCase().includes(q) || d.detail.toLowerCase().includes(q)
      );
    }
    if (sortByDue) {
      items = [...items].sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
    }
    return items;
  }, [all, statusFilter, query, sortByDue]);

  // --- navigation ---
  const navGroups = [
    {
      label: isAdmin ? 'Engagement Management' : 'Engagement',
      items: [
        { id: 'dashboard', label: 'Mission Control' },
        { id: 'deliverables', label: isAdmin ? 'Deliverable Status' : 'Deliverables' },
        { id: 'checkpoint', label: 'Weekly Checkpoint' },
        { id: 'updates', label: isAdmin ? 'Post Updates' : 'Progress Updates' },
        { id: 'tasks', label: isAdmin ? "Christina's Tasks" : 'Your Tasks' },
      ],
    },
    {
      label: 'Reports & Documents',
      items: [
        { id: 'documents', label: 'Documents' },
        { id: 'uploads', label: isAdmin ? "Christina's Files" : 'Upload Videos' },
        ...(isAdmin ? [{ id: 'activity', label: 'Activity Log' }] : []),
      ],
    },
    {
      label: 'Communication',
      items: [
        {
          id: 'secure-message',
          label: 'Secure Messages',
          badge: msgUnread > 0 ? String(msgUnread) : undefined,
        },
        ...(!isAdmin ? [{ id: 'contact', label: 'Contact Glenn' }] : []),
      ],
    },
  ];

  const inputCls =
    'w-full px-4 py-3 border border-black/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1d3557] bg-white';
  const smallInputCls =
    'px-3 py-2 border border-black/10 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#1d3557]';
  const primaryBtn =
    'px-4 py-2 bg-[#1d3557] hover:bg-[#122947] text-white font-bold rounded-lg transition text-xs';
  const panelCls = 'bg-white border border-black/10 rounded-2xl p-4 sm:p-6';

  // ---------- deliverable card ----------

  const deliverableCard = (d: Deliverable) => {
    const s = STATUS[d.status] ?? STATUS.not_started;
    const isOpen = !!expanded[d.id];
    const subDone = d.subtasks.filter((x) => x.done).length;
    const subPct = d.subtasks.length ? Math.round((subDone / d.subtasks.length) * 100) : null;
    const overdue =
      d.dueDate && d.status !== 'completed' && new Date(d.dueDate).getTime() < now;

    return (
      <div key={d.id} className="rounded-xl border border-black/10 bg-white overflow-hidden">
        {/* Row */}
        <button
          onClick={() => setExpanded((e) => ({ ...e, [d.id]: !e[d.id] }))}
          className="w-full flex items-center justify-between p-4 text-left hover:bg-black/[.02] transition"
        >
          <div className="flex items-center gap-4 min-w-0">
            <div className={`w-2 h-10 rounded-full flex-shrink-0 ${s.bar}`} />
            <div className="min-w-0">
              <p className="font-bold text-sm text-[#111]">{d.title}</p>
              <p className="text-xs text-[#555] mc-mono truncate">
                {ASSIGNEES[d.assignedTo] ?? d.assignedTo}
                {d.dueDate && (
                  <span className={overdue ? 'text-red-500 font-bold' : ''}>
                    {' '}· due {fmtDate(d.dueDate)}{overdue ? ' — OVERDUE' : ''}
                  </span>
                )}
                {subPct !== null && ` · ${subDone}/${d.subtasks.length} subtasks`}
                {' '}· updated {fmtDate(d.updatedAt)}
              </p>
              {subPct !== null && <ProgressBar pct={subPct} className="mt-1.5 max-w-[200px]" />}
            </div>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0 ml-3">
            <span className={`px-3 py-1 rounded-full text-xs font-black mc-mono ${s.pill}`}>
              {s.label}
            </span>
            <span className="text-[#555] font-black">{isOpen ? '−' : '+'}</span>
          </div>
        </button>

        {/* Expansion panel */}
        {isOpen && (
          <div className="border-t border-black/10 p-4 sm:p-5 bg-[#faf8f3] space-y-4">
            {d.detail && <p className="text-xs text-[#555]">{d.detail}</p>}

            {d.dependsOnTitle && (
              <p className={`text-xs mc-mono ${d.dependsOnDone ? 'text-[#555]' : 'text-orange-600 font-bold'}`}>
                ⛓ Depends on: {d.dependsOnTitle} {d.dependsOnDone ? '(completed)' : '(not completed yet)'}
              </p>
            )}

            {d.note && (
              <div className="text-xs bg-white border border-black/10 rounded-lg p-3">
                <span className="mc-mono font-black uppercase text-[10px] text-[#1d3557]">
                  Note{isAdmin ? ' (client-visible)' : ' from Glenn'}:
                </span>{' '}
                {d.note}
              </div>
            )}
            {isAdmin && d.internalNote && (
              <div className="text-xs bg-amber-50 border border-amber-200 rounded-lg p-3">
                <span className="mc-mono font-black uppercase text-[10px] text-amber-700">
                  Internal note:
                </span>{' '}
                {d.internalNote}
              </div>
            )}

            {/* Subtasks */}
            {(d.subtasks.length > 0 || isAdmin) && (
              <div>
                <p className="text-[10px] mc-mono font-black uppercase text-[#555] mb-2">
                  Subtasks {subPct !== null && `— ${subPct}%`}
                </p>
                <div className="space-y-1.5">
                  {d.subtasks.map((st) => (
                    <div key={st.id} className="flex items-center gap-2.5">
                      {isAdmin ? (
                        <form action={toggleSubtask}>
                          <input type="hidden" name="id" value={st.id} />
                          <button
                            className={`h-5 w-5 rounded border text-[10px] font-black leading-4 ${
                              st.done
                                ? 'bg-green-500 border-green-500 text-white'
                                : 'border-black/20 bg-white text-transparent hover:text-black/30'
                            }`}
                          >
                            ✓
                          </button>
                        </form>
                      ) : (
                        <span
                          className={`h-5 w-5 rounded border text-[10px] font-black leading-4 text-center ${
                            st.done
                              ? 'bg-green-500 border-green-500 text-white'
                              : 'border-black/20 bg-white text-transparent'
                          }`}
                        >
                          ✓
                        </span>
                      )}
                      <span className={`text-xs ${st.done ? 'line-through text-[#999]' : 'text-[#111]'}`}>
                        {st.title}
                      </span>
                      {isAdmin && (
                        <form action={deleteSubtask} className="ml-auto">
                          <input type="hidden" name="id" value={st.id} />
                          <button className="text-[10px] text-red-400 hover:text-red-600 font-bold">✕</button>
                        </form>
                      )}
                    </div>
                  ))}
                  {isAdmin && (
                    <form action={addSubtask} className="flex gap-2 pt-1">
                      <input type="hidden" name="deliverableId" value={d.id} />
                      <input
                        name="title"
                        required
                        placeholder="Add subtask…"
                        className={`${smallInputCls} flex-1`}
                      />
                      <button className={primaryBtn}>Add</button>
                    </form>
                  )}
                </div>
              </div>
            )}

            {/* Attachments */}
            {d.attachments.length > 0 && (
              <div>
                <p className="text-[10px] mc-mono font-black uppercase text-[#555] mb-2">Attachments</p>
                <div className="flex flex-wrap gap-2">
                  {d.attachments.map((a) => (
                    <a
                      key={a.id}
                      href={`/api/files/${a.id}`}
                      className="text-xs px-3 py-1.5 bg-white border border-black/10 rounded-full hover:border-[#1d3557] text-[#1d3557] font-semibold"
                    >
                      📎 {a.label}
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Admin edit form */}
            {isAdmin && (
              <form
                action={setDeliverable}
                className="border-t border-black/10 pt-4 grid gap-3 sm:grid-cols-2"
              >
                <input type="hidden" name="id" value={d.id} />
                <label className="text-xs text-[#555]">
                  Status
                  <select name="status" defaultValue={d.status} className={`${smallInputCls} w-full mt-1`}>
                    {Object.entries(STATUS).map(([v, m]) => (
                      <option key={v} value={v}>{m.label}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-[#555]">
                  Assigned to
                  <select name="assignedTo" defaultValue={d.assignedTo} className={`${smallInputCls} w-full mt-1`}>
                    {Object.entries(ASSIGNEES).map(([v, l]) => (
                      <option key={v} value={v}>{l}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-[#555]">
                  Due date
                  <input type="date" name="dueDate" defaultValue={dateInputValue(d.dueDate)} className={`${smallInputCls} w-full mt-1`} />
                </label>
                <label className="text-xs text-[#555]">
                  Depends on
                  <select name="dependsOnId" defaultValue={d.dependsOnId ?? ''} className={`${smallInputCls} w-full mt-1`}>
                    <option value="">— none —</option>
                    {all
                      .filter((x) => x.id !== d.id)
                      .map((x) => (
                        <option key={x.id} value={x.id}>{x.title}</option>
                      ))}
                  </select>
                </label>
                <label className="text-xs text-[#555] sm:col-span-2">
                  Client-visible note
                  <input name="note" defaultValue={d.note} placeholder="Shown to Christina" className={`${smallInputCls} w-full mt-1`} />
                </label>
                <label className="text-xs text-[#555] sm:col-span-2">
                  Internal note (only you)
                  <input name="internalNote" defaultValue={d.internalNote} placeholder="Never shown to the client" className={`${smallInputCls} w-full mt-1 bg-amber-50`} />
                </label>
                <div className="sm:col-span-2 flex items-center justify-between">
                  <button className={primaryBtn}>Save Changes</button>
                </div>
              </form>
            )}
            {isAdmin && (
              <form action={deleteDeliverable} className="text-right">
                <input type="hidden" name="id" value={d.id} />
                <button className="text-[10px] font-bold text-red-400 hover:text-red-600">
                  Delete deliverable
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    );
  };

  const checkpointList = (items: Deliverable[], empty: string) => (
    <div className="space-y-2">
      {items.map((d) => {
        const s = STATUS[d.status] ?? STATUS.not_started;
        return (
          <div key={d.id} className="flex items-center gap-3 p-3 rounded-lg bg-white border border-black/10">
            <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${s.dot}`} />
            <span className="text-sm font-semibold text-[#111] flex-1 min-w-0 truncate">{d.title}</span>
            <span className="text-[10px] mc-mono text-[#555] flex-shrink-0">
              {PHASES[d.phase]}{d.dueDate ? ` · due ${fmtDate(d.dueDate)}` : ''}
            </span>
          </div>
        );
      })}
      {items.length === 0 && <p className="text-xs text-[#999] italic">{empty}</p>}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#faf8f3] text-[#111]">
      <div className="bg-[#1d3557] text-white py-2 px-6 text-center text-sm font-medium">
        {isAdmin
          ? 'Admin Portal - Secure Session - Northern Star Systems'
          : 'Client Portal - Secure Session - Confidential'}
      </div>

      {/* Header */}
      <header className="sticky top-0 z-50 bg-white border-b border-black/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <span className="text-2xl font-bold text-[#1d3557]">
              LoveIs<span className="text-[#c65a2e]">Magic</span>
            </span>
            <span className="hidden sm:inline px-3 py-1 bg-[#1d3557]/10 text-[#1d3557] text-sm rounded-full font-medium">
              {isAdmin ? 'Admin Portal' : 'Client Portal'}
            </span>
          </div>
          <div className="flex items-center space-x-4">
            <span className="hidden md:inline text-sm text-[#555]">
              {isAdmin ? 'Session · Glenn Carter (Admin)' : 'Session · Christina Skytt'}
            </span>
            <form action={logout}>
              <button className="px-4 py-2 bg-red-50 hover:bg-red-100 border border-red-300 text-red-700 rounded-lg text-sm transition">
                Logout
              </button>
            </form>
          </div>
        </div>
        <nav className="lg:hidden px-3 pb-2 flex gap-1.5 overflow-x-auto">
          {navGroups.flatMap((g) => g.items).map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveSection(item.id)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                activeSection === item.id ? 'bg-[#1d3557] text-white' : 'bg-black/5 text-[#555]'
              }`}
            >
              {item.label}
              {(item as any).badge && (
                <span className="ml-1.5 bg-green-500/20 text-green-700 text-[10px] px-1.5 py-0.5 rounded-full">
                  {(item as any).badge}
                </span>
              )}
            </button>
          ))}
        </nav>
      </header>

      <div className="flex">
        {/* Sidebar */}
        <div className="hidden lg:block w-72 bg-white border-r border-black/10 min-h-screen p-6">
          <div className="space-y-8">
            {navGroups.map((group) => (
              <div key={group.label}>
                <p className="text-xs font-semibold text-[#555] uppercase tracking-wider mb-4">
                  {group.label}
                </p>
                <div className="space-y-2">
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => setActiveSection(item.id)}
                      className={`w-full flex items-center space-x-3 p-3 rounded-lg transition ${
                        activeSection === item.id
                          ? 'bg-[#1d3557]/10 text-[#111] font-semibold border border-[#1d3557]/30'
                          : 'text-[#555] hover:text-[#111] hover:bg-black/5'
                      }`}
                    >
                      <svg className="h-5 w-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={ICONS[item.id] ?? ICONS.dashboard} />
                      </svg>
                      <span className="text-left text-sm flex-1">{item.label}</span>
                      {(item as any).badge && (
                        <span className="ml-auto bg-green-500/20 text-green-700 text-xs px-2 py-1 rounded-full">
                          {(item as any).badge}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Main */}
        <div className="flex-1 min-w-0 p-4 sm:p-8 bg-[#faf8f3]">
          {/* ---------------- MISSION CONTROL ---------------- */}
          {activeSection === 'dashboard' && (
            <div>
              <div className="flex flex-col sm:flex-row items-start justify-between gap-4 mb-6">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="mc-pulse text-[#c65a2e] text-xs">●</span>
                    <span className="text-[10px] font-black mc-mono uppercase tracking-[0.25em] text-[#555]">
                      Northern Star Systems — Secure Session
                    </span>
                  </div>
                  <h1 className="text-3xl sm:text-4xl font-black tracking-tight uppercase italic text-[#111]">
                    {isAdmin ? 'Admin ' : 'Client '}
                    <span className="text-[#1d3557]">Mission Control</span>
                  </h1>
                  <p className="text-[#555] mc-mono text-xs mt-1">
                    {isAdmin
                      ? `Glenn Carter — Love Is Magic engagement — ${all.length} deliverables under management`
                      : 'Christina Skytt — Love Is Magic — Production Engagement'}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <div className="text-[10px] text-[#555] mc-mono mb-1 uppercase">Overall Progress</div>
                  <div className="font-black text-green-500 mc-mono text-4xl">{overallPct}%</div>
                  <div className="text-[10px] text-[#555] mc-mono">
                    {completedCount} of {all.length} deliverables completed
                  </div>
                </div>
              </div>

              <ProgressBar pct={overallPct} className="mb-8 h-3" />

              {/* KPI Row */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                {[
                  { l: 'Completed', v: String(completedCount), s: 'across all phases', col: 'text-green-500' },
                  { l: 'In Progress', v: String(inProgress), s: 'moving right now', col: 'text-yellow-500' },
                  {
                    l: isAdmin ? 'Waiting on Christina' : 'Waiting on You',
                    v: String(waitingChristina),
                    s: waitingChristina > 0 ? 'action needed' : 'nothing blocked',
                    col: waitingChristina > 0 ? 'text-orange-500' : 'text-[#111]',
                  },
                  {
                    l: isAdmin ? 'Review Needed' : 'Your Open Tasks',
                    v: String(isAdmin ? reviewNeeded : openTasks),
                    s: isAdmin ? 'awaiting your review' : openTasks > 0 ? 'see Your Tasks' : 'all clear',
                    col: 'text-purple-400',
                  },
                ].map((s, i) => (
                  <div key={i} className="bg-white border border-black/10 rounded-xl p-5">
                    <p className="text-[10px] mc-mono uppercase text-[#555] mb-1">{s.l}</p>
                    <p className={`font-black mc-mono text-3xl ${s.col}`}>{s.v}</p>
                    <p className="text-xs text-[#555] mt-1">{s.s}</p>
                  </div>
                ))}
              </div>

              {/* Phase progress */}
              <div className="bg-white border border-black/10 rounded-2xl p-4 sm:p-6 mb-6">
                <h2 className="text-xs font-black mc-mono uppercase tracking-widest text-[#555] mb-5">
                  Phase Progress
                </h2>
                <div className="space-y-4">
                  {Object.entries(PHASES).map(([num, label]) => {
                    const p = Number(num);
                    const items = byPhase(p);
                    if (items.length === 0) return null;
                    const pct = phasePct(p);
                    return (
                      <div key={num}>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-sm font-bold text-[#111]">
                            Phase {num} — {label}
                          </span>
                          <span className="text-xs mc-mono text-[#555]">
                            {items.filter((d) => d.status === 'completed').length}/{items.length} · {pct}%
                          </span>
                        </div>
                        <ProgressBar pct={pct} />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Deliverables by phase */}
              {Object.entries(PHASES).map(([num, label]) => {
                const items = byPhase(Number(num));
                if (items.length === 0) return null;
                return (
                  <div key={num} className="bg-white border border-black/10 rounded-2xl p-4 sm:p-6 mb-6">
                    <h2 className="text-xs font-black mc-mono uppercase tracking-widest text-[#555] mb-5 flex items-center gap-2 flex-wrap">
                      <span>Phase {num} — {label}</span>
                      {isAdmin && HIDDEN_PHASES.includes(Number(num)) && (
                        <span className="normal-case tracking-normal text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 border border-orange-300">
                          Hidden from Christina
                        </span>
                      )}
                    </h2>
                    <div className="space-y-3">{items.map(deliverableCard)}</div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ---------------- DELIVERABLES (search/filter/sort) ---------------- */}
          {activeSection === 'deliverables' && (
            <div>
              <h1 className="text-3xl font-bold text-[#111] mb-2">
                {isAdmin ? 'Deliverable Status' : 'Deliverables'}
              </h1>
              <p className="text-[#555] mb-6">
                {isAdmin
                  ? 'Full production control: status, assignee, due dates, subtasks, notes, dependencies.'
                  : 'Everything in your engagement — expand any item for subtasks, notes, and files.'}
              </p>

              {/* Toolbar */}
              <div className="flex flex-wrap gap-3 mb-6 items-center">
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search deliverables…"
                  className={`${smallInputCls} w-56`}
                />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className={smallInputCls}
                >
                  <option value="all">All statuses</option>
                  {Object.entries(STATUS).map(([v, m]) => (
                    <option key={v} value={v}>{m.label}</option>
                  ))}
                </select>
                <label className="flex items-center gap-2 text-xs text-[#555]">
                  <input type="checkbox" checked={sortByDue} onChange={(e) => setSortByDue(e.target.checked)} />
                  Sort by due date
                </label>
                <span className="text-xs mc-mono text-[#999] ml-auto">
                  {filtered.length} of {all.length} shown
                </span>
              </div>

              {sortByDue || statusFilter !== 'all' || query.trim() ? (
                <div className="space-y-3">{filtered.map(deliverableCard)}</div>
              ) : (
                Object.entries(PHASES).map(([num, label]) => {
                  const items = byPhase(Number(num));
                  if (items.length === 0 && !isAdmin) return null;
                  return (
                    <div key={num} className={`${panelCls} mb-6`}>
                      <div className="flex items-center justify-between mb-2">
                        <h2 className="text-xs font-black mc-mono uppercase tracking-widest text-[#555]">
                          Phase {num} — {label}
                        </h2>
                        <span className="text-xs mc-mono text-[#555]">{phasePct(Number(num))}%</span>
                      </div>
                      <ProgressBar pct={phasePct(Number(num))} className="mb-4" />
                      <div className="space-y-3">{items.map(deliverableCard)}</div>
                      {isAdmin && (
                        <form action={createDeliverable} className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-black/10">
                          <input type="hidden" name="phase" value={num} />
                          <input name="title" required placeholder={`Add deliverable to Phase ${num}…`} className={`${smallInputCls} flex-1 min-w-[180px]`} />
                          <input name="detail" placeholder="Short description (optional)" className={`${smallInputCls} flex-1 min-w-[180px]`} />
                          <button className={primaryBtn}>Add</button>
                        </form>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* ---------------- WEEKLY CHECKPOINT ---------------- */}
          {activeSection === 'checkpoint' && (
            <div>
              <h1 className="text-3xl font-bold text-[#111] mb-2">Weekly Checkpoint</h1>
              <p className="text-[#555] mb-8">
                Auto-generated from live deliverable data — what moved, what&rsquo;s stuck, what&rsquo;s next.
              </p>
              <div className="grid gap-6 lg:grid-cols-2">
                <div className={panelCls}>
                  <h2 className="text-xs font-black mc-mono uppercase tracking-widest text-green-600 mb-4">
                    ✓ Completed this week
                  </h2>
                  {checkpointList(checkpoint.completed, 'Nothing completed in the last 7 days.')}
                </div>
                <div className={panelCls}>
                  <h2 className="text-xs font-black mc-mono uppercase tracking-widest text-yellow-600 mb-4">
                    ▸ In motion
                  </h2>
                  {checkpointList(checkpoint.pending, 'Nothing currently in progress.')}
                </div>
                <div className={panelCls}>
                  <h2 className="text-xs font-black mc-mono uppercase tracking-widest text-orange-600 mb-4">
                    ⏸ Blocked / waiting
                  </h2>
                  {checkpointList(checkpoint.blocked, 'Nothing is blocked. Clean board.')}
                </div>
                <div className={panelCls}>
                  <h2 className="text-xs font-black mc-mono uppercase tracking-widest text-[#1d3557] mb-4">
                    → Up next
                  </h2>
                  {checkpointList(checkpoint.next, 'No queued deliverables.')}
                </div>
              </div>
            </div>
          )}

          {/* ---------------- UPDATES ---------------- */}
          {activeSection === 'updates' && (
            <div>
              <h1 className="text-3xl font-bold text-[#111] mb-2">
                {isAdmin ? 'Post Updates' : 'Progress Updates'}
              </h1>
              <p className="text-[#555] mb-8">
                {isAdmin
                  ? 'What you publish here lands on Christina’s portal instantly.'
                  : 'Weekly notes from Glenn on what moved and what’s next.'}
              </p>
              {isAdmin && (
                <form action={createUpdate} className={`${panelCls} mb-6 space-y-3 max-w-3xl`}>
                  <input name="title" required placeholder="Title — e.g. Week 3: speaker page is live" className={inputCls} />
                  <textarea name="body" required rows={4} placeholder="What happened, what's next…" className={`${inputCls} resize-y`} />
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs text-[#555]">
                      <input type="checkbox" name="pinned" /> Pin to top
                    </label>
                    <button className={primaryBtn}>Publish Update</button>
                  </div>
                </form>
              )}
              <div className="space-y-4 max-w-3xl">
                {data.updates.map((u) => (
                  <div key={u.id} className={panelCls}>
                    <div className="flex items-baseline justify-between gap-4">
                      <h3 className="font-bold text-[#111]">
                        {u.pinned && <span className="text-[#c65a2e] mr-1">★</span>}
                        {u.title}
                      </h3>
                      <div className="flex items-center gap-3 flex-shrink-0">
                        <span className="text-xs text-[#555] mc-mono">{fmtDate(u.createdAt)}</span>
                        {isAdmin && (
                          <form action={deleteUpdate}>
                            <input type="hidden" name="id" value={u.id} />
                            <button className="text-xs font-bold text-red-400 hover:text-red-600">Delete</button>
                          </form>
                        )}
                      </div>
                    </div>
                    <p className="mt-2 text-sm text-[#333] leading-relaxed whitespace-pre-wrap">{u.body}</p>
                  </div>
                ))}
                {data.updates.length === 0 && <p className="text-sm text-[#999] italic">No updates posted yet.</p>}
              </div>
            </div>
          )}

          {/* ---------------- TASKS ---------------- */}
          {activeSection === 'tasks' && (
            <div>
              <h1 className="text-3xl font-bold text-[#111] mb-2">
                {isAdmin ? "Christina's Tasks" : 'Your Tasks'}
              </h1>
              <p className="text-[#555] mb-8">
                {isAdmin
                  ? 'Producer-level accountability: assign weekly tasks with deadlines.'
                  : 'The producer keeps the machine — and you — on schedule. These are yours.'}
              </p>
              {isAdmin && (
                <form action={createTask} className={`${panelCls} mb-6 space-y-3 max-w-3xl`}>
                  <input name="title" required placeholder="Task — e.g. Record intro video selfie clips" className={inputCls} />
                  <div className="flex flex-wrap gap-3">
                    <input name="note" placeholder="Details (optional)" className={`${inputCls} flex-1 min-w-[180px]`} />
                    <input type="date" name="dueDate" className="px-3 py-2 border border-black/10 rounded-lg text-sm bg-white" />
                    <button className={primaryBtn}>Add Task</button>
                  </div>
                </form>
              )}
              <div className="space-y-3 max-w-3xl">
                {data.tasks.map((t) => (
                  <div
                    key={t.id}
                    className={`flex items-center gap-4 p-4 rounded-xl border transition ${
                      t.done ? 'border-green-500/20 bg-green-500/10 opacity-70' : 'border-black/10 bg-white'
                    }`}
                  >
                    {isAdmin ? (
                      <form action={toggleTask}>
                        <input type="hidden" name="id" value={t.id} />
                        <button
                          className={`h-6 w-6 rounded-full border-2 text-xs font-black leading-5 ${
                            t.done
                              ? 'bg-green-500 border-green-500 text-white'
                              : 'border-[#c65a2e] text-transparent hover:text-[#c65a2e]'
                          }`}
                        >
                          ✓
                        </button>
                      </form>
                    ) : (
                      <span
                        className={`h-6 w-6 rounded-full border-2 text-xs font-black leading-5 text-center ${
                          t.done ? 'bg-green-500 border-green-500 text-white' : 'border-[#c65a2e] text-transparent'
                        }`}
                      >
                        ✓
                      </span>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-bold text-[#111] ${t.done ? 'line-through' : ''}`}>{t.title}</p>
                      {t.note && <p className="text-xs text-[#555]">{t.note}</p>}
                      {t.dueDate && !t.done && (
                        <p className="text-xs text-[#c65a2e] font-bold mc-mono mt-0.5">Due {fmtDate(t.dueDate)}</p>
                      )}
                    </div>
                    {isAdmin && (
                      <form action={deleteTask}>
                        <input type="hidden" name="id" value={t.id} />
                        <button className="text-xs font-bold text-red-400 hover:text-red-600">Delete</button>
                      </form>
                    )}
                  </div>
                ))}
                {data.tasks.length === 0 && <p className="text-sm text-[#999] italic">Nothing on the list right now.</p>}
              </div>
            </div>
          )}

          {/* ---------------- DOCUMENTS ---------------- */}
          {activeSection === 'documents' && (
            <div>
              <h1 className="text-3xl font-bold text-[#111] mb-2">Documents</h1>
              <p className="text-[#555] mb-8">
                {isAdmin
                  ? 'Upload production assets — optionally attach them to a deliverable.'
                  : 'Plans, drafts, and finished assets — download anytime.'}
              </p>
              {isAdmin && (
                <form action={uploadDocument} className={`${panelCls} mb-6 space-y-3 max-w-3xl`}>
                  <input name="label" placeholder="Label shown to Christina — e.g. Signature Talk Script v1" className={inputCls} />
                  <div className="flex flex-wrap items-center gap-3">
                    <input type="file" name="file" required className="text-xs flex-1 min-w-[160px]" />
                    <select name="deliverableId" defaultValue="" className={smallInputCls}>
                      <option value="">Not linked to a deliverable</option>
                      {all.map((d) => (
                        <option key={d.id} value={d.id}>{d.title}</option>
                      ))}
                    </select>
                    <button className={primaryBtn}>Upload</button>
                  </div>
                </form>
              )}
              <div className="space-y-3 max-w-3xl">
                {data.documents.filter((doc) => doc.uploadedBy !== 'christina').map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between gap-4 p-4 rounded-xl border border-black/10 bg-white">
                    <a href={`/api/files/${doc.id}`} className="flex items-center gap-4 min-w-0 group">
                      <div className="w-2 h-10 rounded-full flex-shrink-0 bg-[#1d3557]" />
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[#111] truncate group-hover:text-[#1d3557]">{doc.label}</p>
                        <p className="text-xs text-[#555] mc-mono">
                          {fmtBytes(doc.size)} · {fmtDate(doc.uploadedAt)}
                          {doc.deliverableTitle && ` · 📎 ${doc.deliverableTitle}`}
                        </p>
                      </div>
                    </a>
                    <div className="flex items-center gap-4 flex-shrink-0">
                      <a href={`/api/files/${doc.id}`} className="text-xs font-black mc-mono text-[#1d3557] hover:underline">
                        DOWNLOAD ↓
                      </a>
                      {isAdmin && (
                        <form action={deleteDocument}>
                          <input type="hidden" name="id" value={doc.id} />
                          <button className="text-xs font-bold text-red-400 hover:text-red-600">Delete</button>
                        </form>
                      )}
                    </div>
                  </div>
                ))}
                {data.documents.length === 0 && <p className="text-sm text-[#999] italic">No documents yet.</p>}
              </div>
            </div>
          )}

          {/* ---------------- UPLOADS (client sends video → admin downloads) ---------------- */}
          {activeSection === 'uploads' && (
            <div>
              <h1 className="text-3xl font-bold text-[#111] mb-2">
                {isAdmin ? "Christina's Files" : 'Upload Videos'}
              </h1>
              <p className="text-[#555] mb-8">
                {isAdmin
                  ? 'Everything Christina has sent — download and pull it into production.'
                  : 'Send me your video files here — drag them in, and I take it from there.'}
              </p>

              {!isAdmin && (
                <div className="max-w-3xl mb-8">
                  <VideoUploader />
                </div>
              )}

              <div className="space-y-3 max-w-3xl">
                {data.documents
                  .filter((doc) => doc.uploadedBy === 'christina')
                  .map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-4 p-4 rounded-xl border border-black/10 bg-white"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="w-2 h-10 rounded-full flex-shrink-0 bg-[#c65a2e]" />
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-[#111] truncate">{doc.label}</p>
                          <p className="text-xs text-[#555] mc-mono">
                            {fmtBytes(doc.size)} · {fmtDate(doc.uploadedAt)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4 flex-shrink-0">
                        <a
                          href={`/api/files/${doc.id}`}
                          className="text-xs font-black mc-mono text-[#1d3557] hover:underline"
                        >
                          DOWNLOAD ↓
                        </a>
                        {isAdmin && (
                          <form action={deleteDocument}>
                            <input type="hidden" name="id" value={doc.id} />
                            <button className="text-xs font-bold text-red-400 hover:text-red-600">Delete</button>
                          </form>
                        )}
                      </div>
                    </div>
                  ))}
                {data.documents.filter((doc) => doc.uploadedBy === 'christina').length === 0 && (
                  <p className="text-sm text-[#999] italic">
                    {isAdmin ? 'Nothing uploaded yet.' : 'Nothing uploaded yet — drop your first video above.'}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* ---------------- ACTIVITY LOG (admin) ---------------- */}
          {activeSection === 'activity' && isAdmin && (
            <div>
              <h1 className="text-3xl font-bold text-[#111] mb-2">Activity Log</h1>
              <p className="text-[#555] mb-8">Who changed what, when — including automated status changes.</p>
              <div className="space-y-2 max-w-3xl">
                {data.activity.map((a) => (
                  <div key={a.id} className="flex items-start gap-3 p-3 rounded-lg bg-white border border-black/10">
                    <span
                      className={`mt-0.5 px-2 py-0.5 rounded-full text-[9px] font-black mc-mono uppercase flex-shrink-0 ${
                        a.actor === 'system'
                          ? 'bg-purple-500/15 text-purple-700'
                          : a.actor === 'glenn'
                            ? 'bg-[#1d3557]/10 text-[#1d3557]'
                            : 'bg-[#c65a2e]/15 text-[#c65a2e]'
                      }`}
                    >
                      {a.actor}
                    </span>
                    <span className="text-sm text-[#333] flex-1">{a.action}</span>
                    <span className="text-[10px] mc-mono text-[#999] flex-shrink-0">{fmtDateTime(a.createdAt)}</span>
                  </div>
                ))}
                {data.activity.length === 0 && <p className="text-sm text-[#999] italic">No activity yet.</p>}
              </div>
            </div>
          )}

          {/* ---------------- SECURE MESSAGES ---------------- */}
          {activeSection === 'secure-message' && (
            <div>
              <h1 className="text-3xl font-bold text-[#111] mb-2">Secure Messages</h1>
              <p className="text-[#555] mb-8">
                Private channel between {isAdmin ? 'you and Christina Skytt' : 'you and Glenn Carter (Northern Star Systems)'}.
              </p>
              <div className="bg-white border border-black/10 rounded-xl p-4 sm:p-6 h-[600px] flex flex-col max-w-3xl">
                <div className="flex items-center space-x-4 mb-6 pb-4 border-b border-black/10">
                  <div className="w-12 h-12 bg-[#1d3557] rounded-full flex items-center justify-center text-white font-bold">
                    {isAdmin ? 'C' : 'G'}
                  </div>
                  <div>
                    <p className="font-bold">{isAdmin ? 'Christina Skytt (Client)' : 'Glenn Carter (Producer)'}</p>
                    <p className="text-sm text-[#555]">Secure channel · auto-refreshing · read receipts</p>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto space-y-3 mb-4">
                  {msgs.length === 0 ? (
                    <p className="text-sm text-[#999] text-center mt-8">No messages yet. Start the conversation below.</p>
                  ) : (
                    msgs.map((m) => (
                      <div key={m.id} className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
                        <div className={`p-3 rounded-2xl max-w-lg ${m.mine ? 'bg-[#1d3557] text-white' : 'bg-[#f2efe6] text-[#111]'}`}>
                          {m.tag && (
                            <p className={`text-[10px] mc-mono font-black mb-1 ${m.mine ? 'text-white/70' : 'text-[#1d3557]'}`}>
                              📌 {m.tag}
                            </p>
                          )}
                          <p className="whitespace-pre-wrap break-words">{m.body}</p>
                          <p className={`text-[10px] mt-1 ${m.mine ? 'text-white/60' : 'text-[#999]'}`}>
                            {new Date(m.createdAt).toLocaleString()}
                            {m.mine && (m.readAt ? ' · Read ✓✓' : ' · Delivered ✓')}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendMessage();
                  }}
                  className="space-y-2"
                >
                  <select value={msgTag} onChange={(e) => setMsgTag(e.target.value)} className={`${smallInputCls} w-full`}>
                    <option value="">No deliverable tag</option>
                    {all.map((d) => (
                      <option key={d.id} value={d.title}>📌 {d.title}</option>
                    ))}
                  </select>
                  <div className="flex gap-3">
                    <input
                      type="text"
                      value={msgInput}
                      onChange={(e) => setMsgInput(e.target.value)}
                      placeholder="Type your message..."
                      className="flex-1 px-4 py-3 border border-black/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1d3557]"
                    />
                    <button
                      type="submit"
                      disabled={msgSending || !msgInput.trim()}
                      className="px-6 py-3 bg-[#1d3557] text-white rounded-lg font-medium hover:bg-[#122947] transition disabled:opacity-60"
                    >
                      {msgSending ? 'Sending…' : 'Send'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* ---------------- CONTACT (client only) ---------------- */}
          {activeSection === 'contact' && !isAdmin && (
            <div>
              <h1 className="text-3xl font-bold text-[#111] mb-2">Contact Glenn</h1>
              <p className="text-[#555] mb-8">Reach me directly, any time — or use Secure Messages and I’ll reply there.</p>
              <div className="grid gap-4 sm:grid-cols-3 max-w-3xl">
                <a href={`tel:${phone}`} className="bg-[#1d3557] hover:bg-[#122947] text-white rounded-2xl p-6 text-center transition">
                  <p className="text-3xl mb-2">📞</p>
                  <p className="font-black mc-mono text-sm uppercase">Call</p>
                  <p className="text-xs text-white/70 mt-1 mc-mono">{phone}</p>
                </a>
                <a href={`sms:${phone}`} className="bg-[#c65a2e] hover:bg-[#a84a24] text-white rounded-2xl p-6 text-center transition">
                  <p className="text-3xl mb-2">💬</p>
                  <p className="font-black mc-mono text-sm uppercase">Text</p>
                  <p className="text-xs text-white/70 mt-1 mc-mono">{phone}</p>
                </a>
                <a href={`mailto:${email}`} className="bg-white border border-black/10 hover:bg-black/5 text-[#111] rounded-2xl p-6 text-center transition">
                  <p className="text-3xl mb-2">✉️</p>
                  <p className="font-black mc-mono text-sm uppercase">Email</p>
                  <p className="text-xs text-[#555] mt-1 mc-mono break-all">{email}</p>
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
