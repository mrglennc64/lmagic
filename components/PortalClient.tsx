'use client';

import { useEffect, useState } from 'react';
import {
  createTask,
  createUpdate,
  deleteDocument,
  deleteTask,
  deleteUpdate,
  logout,
  setDeliverable,
  toggleTask,
  uploadDocument,
} from '@/app/actions';

// ---------- types (serialized from the server page) ----------

type Deliverable = {
  id: string;
  phase: number;
  title: string;
  detail: string;
  status: string;
  note: string;
};
type Update = { id: string; title: string; body: string; pinned: boolean; createdAt: string };
type Task = { id: string; title: string; note: string; dueDate: string | null; done: boolean };
type Doc = { id: string; label: string; original: string; size: number; uploadedAt: string };
type Msg = { id: string; sender: string; body: string; createdAt: string; mine: boolean };

export type PortalData = {
  deliverables: Deliverable[];
  updates: Update[];
  tasks: Task[];
  documents: Doc[];
};

// ---------- status + formatting helpers ----------

const STATUS: Record<
  string,
  { label: string; bar: string; pill: string; row: string }
> = {
  not_started: {
    label: 'Not Started',
    bar: 'bg-gray-300',
    pill: 'bg-gray-500/10 text-gray-500 border border-gray-400/30',
    row: 'border-black/10 bg-white hover:bg-black/[.03]',
  },
  in_progress: {
    label: 'In Progress',
    bar: 'bg-yellow-500',
    pill: 'bg-yellow-500/20 text-yellow-700 border border-yellow-500/30',
    row: 'border-yellow-500/30 bg-yellow-500/10 hover:bg-yellow-500/20',
  },
  in_review: {
    label: 'In Review',
    bar: 'bg-purple-500',
    pill: 'bg-purple-500/20 text-purple-700 border border-purple-500/30',
    row: 'border-purple-500/30 bg-purple-500/10 hover:bg-purple-500/20',
  },
  done: {
    label: 'Done',
    bar: 'bg-green-500',
    pill: 'bg-green-500/20 text-green-700 border border-green-500/30',
    row: 'border-green-500/20 bg-green-500/10 hover:bg-green-500/20',
  },
};

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

const fmtBytes = (n: number) =>
  n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`;

// ---------- sidebar icons (heroicon paths, same style as TrapLawPro) ----------

const ICONS: Record<string, string> = {
  dashboard: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
  deliverables: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
  updates: 'M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z',
  tasks: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-1 7l-3 3-1.5-1.5',
  documents: 'M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z',
  'secure-message':
    'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z',
  contact: 'M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z',
};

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

  // --- secure messaging (same polling pattern as TrapLawPro) ---
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [msgInput, setMsgInput] = useState('');
  const [msgSending, setMsgSending] = useState(false);
  const [msgUnread, setMsgUnread] = useState(0);

  const loadUnread = async () => {
    try {
      const r = await fetch('/api/messages/unread');
      if (r.ok) {
        const d = await r.json();
        setMsgUnread(d.unread || 0);
      }
    } catch {}
  };
  const loadMessages = async () => {
    try {
      const r = await fetch('/api/messages');
      if (r.ok) {
        const d = await r.json();
        setMsgs(d.messages || []);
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
        body: JSON.stringify({ body: text }),
      });
      if (r.ok) {
        setMsgInput('');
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
  const phase1 = data.deliverables.filter((d) => d.phase === 1);
  const phase2 = data.deliverables.filter((d) => d.phase === 2);
  const p1done = phase1.filter((d) => d.status === 'done').length;
  const p1pct = phase1.length ? Math.round((p1done / phase1.length) * 100) : 0;
  const inProgress = data.deliverables.filter((d) => d.status === 'in_progress').length;
  const openTasks = data.tasks.filter((t) => !t.done).length;

  // --- navigation ---
  const navGroups = [
    {
      label: isAdmin ? 'Engagement Management' : 'Engagement',
      items: [
        { id: 'dashboard', label: 'Mission Control' },
        { id: 'deliverables', label: isAdmin ? 'Deliverable Status' : 'Deliverables' },
        { id: 'updates', label: isAdmin ? 'Post Updates' : 'Progress Updates' },
        { id: 'tasks', label: isAdmin ? "Christina's Tasks" : 'Your Tasks' },
      ],
    },
    {
      label: 'Reports & Documents',
      items: [{ id: 'documents', label: 'Documents' }],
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

  const sessionLabel = isAdmin
    ? 'Session · Glenn Carter (Admin)'
    : 'Session · Christina Skytt';

  const inputCls =
    'w-full px-4 py-3 border border-black/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1d3557] bg-white';
  const primaryBtn =
    'px-4 py-2 bg-[#1d3557] hover:bg-[#122947] text-white font-bold rounded-lg transition text-xs';
  const panelCls = 'bg-white border border-black/10 rounded-2xl p-6';

  const deliverableRow = (d: Deliverable) => {
    const s = STATUS[d.status] ?? STATUS.not_started;
    return (
      <div
        key={d.id}
        className={`flex items-center justify-between p-4 rounded-xl border transition-all ${s.row}`}
      >
        <div className="flex items-center gap-4 min-w-0">
          <div className={`w-2 h-10 rounded-full flex-shrink-0 ${s.bar}`} />
          <div className="min-w-0">
            <p className="font-bold text-sm text-[#111]">{d.title}</p>
            <p className="text-xs text-[#555] mc-mono truncate">{d.detail}</p>
            {d.note && <p className="text-xs text-[#1d3557] mt-0.5 italic">Note: {d.note}</p>}
          </div>
        </div>
        <span
          className={`ml-3 flex-shrink-0 px-3 py-1 rounded-full text-xs font-black mc-mono ${s.pill}`}
        >
          {s.label}
        </span>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#faf8f3] text-[#111]">
      {/* Secure-session banner */}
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
            <span className="hidden md:inline text-sm text-[#555]">{sessionLabel}</span>
            <form action={logout}>
              <button className="px-4 py-2 bg-red-50 hover:bg-red-100 border border-red-300 text-red-700 rounded-lg text-sm transition">
                Logout
              </button>
            </form>
          </div>
        </div>
        {/* Mobile nav chips */}
        <nav className="lg:hidden px-3 pb-2 flex gap-1.5 overflow-x-auto">
          {navGroups.flatMap((g) => g.items).map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveSection(item.id)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                activeSection === item.id
                  ? 'bg-[#1d3557] text-white'
                  : 'bg-black/5 text-[#555]'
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
                      <svg
                        className="h-5 w-5 flex-shrink-0"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d={ICONS[item.id] ?? ICONS.dashboard}
                        />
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
              <div className="flex flex-col sm:flex-row items-start justify-between gap-4 mb-8">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="mc-pulse text-[#c65a2e] text-xs">●</span>
                    <span className="text-[10px] font-black mc-mono uppercase tracking-[0.25em] text-[#555]">
                      Northern Star Systems — Secure Session
                    </span>
                  </div>
                  <h1 className="text-3xl sm:text-4xl font-black tracking-tight uppercase italic text-[#111]">
                    {isAdmin ? 'Admin' : 'Client'}{' '}
                    <span className="text-[#1d3557]">Mission Control</span>
                  </h1>
                  <p className="text-[#555] mc-mono text-xs mt-1">
                    {isAdmin
                      ? `Glenn Carter — Love Is Magic engagement — ${data.deliverables.length} deliverables under management`
                      : 'Christina Skytt — Love Is Magic — Phase 1 · 6-Week Production Package'}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <div className="text-[10px] text-[#555] mc-mono mb-1 uppercase">
                    Phase 1 Complete
                  </div>
                  <div className="font-black text-green-500 mc-mono text-4xl">{p1pct}%</div>
                  <div className="text-[10px] text-[#555] mc-mono">
                    {p1done} of {phase1.length} deliverables done
                  </div>
                </div>
              </div>

              {/* KPI Row */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                {[
                  { l: 'Deliverables Done', v: String(p1done + phase2.filter((d) => d.status === 'done').length), s: 'across both phases', col: 'text-green-500' },
                  { l: 'In Progress', v: String(inProgress), s: 'moving right now', col: 'text-yellow-500' },
                  { l: isAdmin ? 'Open Client Tasks' : 'Your Open Tasks', v: String(openTasks), s: openTasks > 0 ? 'action needed' : 'all clear', col: openTasks > 0 ? 'text-red-400' : 'text-[#111]' },
                  { l: 'Progress Updates', v: String(data.updates.length), s: 'posted to this portal', col: 'text-purple-400' },
                ].map((s, i) => (
                  <div key={i} className="bg-white border border-black/10 rounded-xl p-5">
                    <p className="text-[10px] mc-mono uppercase text-[#555] mb-1">{s.l}</p>
                    <p className={`font-black mc-mono text-3xl ${s.col}`}>{s.v}</p>
                    <p className="text-xs text-[#555] mt-1">{s.s}</p>
                  </div>
                ))}
              </div>

              {/* Phase 1 deliverables */}
              <div className="bg-white border border-black/10 rounded-2xl p-4 sm:p-6 mb-6">
                <div className="flex items-center justify-between mb-5">
                  <h2 className="text-xs font-black mc-mono uppercase tracking-widest text-[#555]">
                    Phase 1 — Production Package
                  </h2>
                  <span className="text-xs px-3 py-1 bg-[#1d3557]/10 text-[#1d3557] font-bold rounded-full mc-mono">
                    6 weeks
                  </span>
                </div>
                <div className="space-y-3">{phase1.map(deliverableRow)}</div>
              </div>

              {/* Phase 2 deliverables */}
              <div className="bg-white border border-black/10 rounded-2xl p-4 sm:p-6">
                <div className="flex items-center justify-between mb-5">
                  <h2 className="text-xs font-black mc-mono uppercase tracking-widest text-[#555]">
                    Phase 2 — Strategic + Production Retainer
                  </h2>
                  <span className="text-xs px-3 py-1 bg-[#1d3557]/10 text-[#1d3557] font-bold rounded-full mc-mono">
                    3 months
                  </span>
                </div>
                <div className="space-y-3">{phase2.map(deliverableRow)}</div>
              </div>
            </div>
          )}

          {/* ---------------- DELIVERABLES ---------------- */}
          {activeSection === 'deliverables' && (
            <div>
              <h1 className="text-3xl font-bold text-[#111] mb-2">
                {isAdmin ? 'Deliverable Status' : 'Deliverables'}
              </h1>
              <p className="text-[#555] mb-8">
                {isAdmin
                  ? 'Set the status Christina sees. Notes appear on her portal.'
                  : 'Everything included in your engagement, and where each piece stands.'}
              </p>
              {[
                { label: 'Phase 1 — Production Package', items: phase1 },
                { label: 'Phase 2 — Strategic + Production Retainer', items: phase2 },
              ].map((group) => (
                <div key={group.label} className={`${panelCls} mb-6`}>
                  <h2 className="text-xs font-black mc-mono uppercase tracking-widest text-[#555] mb-5">
                    {group.label}
                  </h2>
                  <div className="space-y-3">
                    {group.items.map((d) =>
                      isAdmin ? (
                        <form
                          key={d.id}
                          action={setDeliverable}
                          className="flex flex-wrap items-center gap-3 p-4 rounded-xl border border-black/10 bg-white"
                        >
                          <input type="hidden" name="id" value={d.id} />
                          <div className={`w-2 h-10 rounded-full flex-shrink-0 ${(STATUS[d.status] ?? STATUS.not_started).bar}`} />
                          <span className="font-bold text-sm text-[#111] flex-1 min-w-[160px]">
                            {d.title}
                          </span>
                          <select
                            name="status"
                            defaultValue={d.status}
                            className="px-3 py-2 border border-black/10 rounded-lg text-xs bg-white"
                          >
                            {Object.entries(STATUS).map(([value, meta]) => (
                              <option key={value} value={value}>
                                {meta.label}
                              </option>
                            ))}
                          </select>
                          <input
                            name="note"
                            defaultValue={d.note}
                            placeholder="Note shown to Christina (optional)"
                            className="flex-1 min-w-[180px] px-3 py-2 border border-black/10 rounded-lg text-xs"
                          />
                          <button className={primaryBtn}>Save</button>
                        </form>
                      ) : (
                        deliverableRow(d)
                      )
                    )}
                  </div>
                </div>
              ))}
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
                  <input
                    name="title"
                    required
                    placeholder="Title — e.g. Week 3: speaker page is live"
                    className={inputCls}
                  />
                  <textarea
                    name="body"
                    required
                    rows={4}
                    placeholder="What happened, what's next…"
                    className={`${inputCls} resize-y`}
                  />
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
                            <button className="text-xs font-bold text-red-400 hover:text-red-600">
                              Delete
                            </button>
                          </form>
                        )}
                      </div>
                    </div>
                    <p className="mt-2 text-sm text-[#333] leading-relaxed whitespace-pre-wrap">
                      {u.body}
                    </p>
                  </div>
                ))}
                {data.updates.length === 0 && (
                  <p className="text-sm text-[#999] italic">No updates posted yet.</p>
                )}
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
                  <input
                    name="title"
                    required
                    placeholder="Task — e.g. Record intro video selfie clips"
                    className={inputCls}
                  />
                  <div className="flex flex-wrap gap-3">
                    <input
                      name="note"
                      placeholder="Details (optional)"
                      className={`${inputCls} flex-1 min-w-[180px]`}
                    />
                    <input
                      type="date"
                      name="dueDate"
                      className="px-3 py-2 border border-black/10 rounded-lg text-sm bg-white"
                    />
                    <button className={primaryBtn}>Add Task</button>
                  </div>
                </form>
              )}
              <div className="space-y-3 max-w-3xl">
                {data.tasks.map((t) => (
                  <div
                    key={t.id}
                    className={`flex items-center gap-4 p-4 rounded-xl border transition ${
                      t.done
                        ? 'border-green-500/20 bg-green-500/10 opacity-70'
                        : 'border-black/10 bg-white'
                    }`}
                  >
                    {isAdmin ? (
                      <form action={toggleTask}>
                        <input type="hidden" name="id" value={t.id} />
                        <button
                          aria-label={t.done ? 'Mark open' : 'Mark done'}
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
                          t.done
                            ? 'bg-green-500 border-green-500 text-white'
                            : 'border-[#c65a2e] text-transparent'
                        }`}
                      >
                        ✓
                      </span>
                    )}
                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-sm font-bold text-[#111] ${
                          t.done ? 'line-through' : ''
                        }`}
                      >
                        {t.title}
                      </p>
                      {t.note && <p className="text-xs text-[#555]">{t.note}</p>}
                      {t.dueDate && !t.done && (
                        <p className="text-xs text-[#c65a2e] font-bold mc-mono mt-0.5">
                          Due {fmtDate(t.dueDate)}
                        </p>
                      )}
                    </div>
                    {isAdmin && (
                      <form action={deleteTask}>
                        <input type="hidden" name="id" value={t.id} />
                        <button className="text-xs font-bold text-red-400 hover:text-red-600">
                          Delete
                        </button>
                      </form>
                    )}
                  </div>
                ))}
                {data.tasks.length === 0 && (
                  <p className="text-sm text-[#999] italic">Nothing on the list right now.</p>
                )}
              </div>
            </div>
          )}

          {/* ---------------- DOCUMENTS ---------------- */}
          {activeSection === 'documents' && (
            <div>
              <h1 className="text-3xl font-bold text-[#111] mb-2">Documents</h1>
              <p className="text-[#555] mb-8">
                {isAdmin
                  ? 'Upload deliverables and reference documents for Christina.'
                  : 'Plans, drafts, and finished assets — download anytime.'}
              </p>
              {isAdmin && (
                <form action={uploadDocument} className={`${panelCls} mb-6 space-y-3 max-w-3xl`}>
                  <input
                    name="label"
                    placeholder="Label shown to Christina — e.g. Execution Plan (PDF)"
                    className={inputCls}
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    <input type="file" name="file" required className="text-xs flex-1 min-w-[180px]" />
                    <button className={primaryBtn}>Upload</button>
                  </div>
                </form>
              )}
              <div className="space-y-3 max-w-3xl">
                {data.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-4 p-4 rounded-xl border border-black/10 bg-white"
                  >
                    <a href={`/api/files/${doc.id}`} className="flex items-center gap-4 min-w-0 group">
                      <div className="w-2 h-10 rounded-full flex-shrink-0 bg-[#1d3557]" />
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[#111] truncate group-hover:text-[#1d3557]">
                          {doc.label}
                        </p>
                        <p className="text-xs text-[#555] mc-mono">
                          {fmtBytes(doc.size)} · added {fmtDate(doc.uploadedAt)}
                        </p>
                      </div>
                    </a>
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
                          <button className="text-xs font-bold text-red-400 hover:text-red-600">
                            Delete
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                ))}
                {data.documents.length === 0 && (
                  <p className="text-sm text-[#999] italic">No documents yet.</p>
                )}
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
                    <p className="font-bold">
                      {isAdmin ? 'Christina Skytt (Client)' : 'Glenn Carter (Producer)'}
                    </p>
                    <p className="text-sm text-[#555]">Secure channel · auto-refreshing</p>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto space-y-3 mb-4">
                  {msgs.length === 0 ? (
                    <p className="text-sm text-[#999] text-center mt-8">
                      No messages yet. Start the conversation below.
                    </p>
                  ) : (
                    msgs.map((m) => (
                      <div key={m.id} className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`p-3 rounded-2xl max-w-lg ${
                            m.mine ? 'bg-[#1d3557] text-white' : 'bg-[#f2efe6] text-[#111]'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{m.body}</p>
                          <p className={`text-[10px] mt-1 ${m.mine ? 'text-white/60' : 'text-[#999]'}`}>
                            {new Date(m.createdAt).toLocaleString()}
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
                  className="flex gap-3"
                >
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
                </form>
              </div>
            </div>
          )}

          {/* ---------------- CONTACT (client only) ---------------- */}
          {activeSection === 'contact' && !isAdmin && (
            <div>
              <h1 className="text-3xl font-bold text-[#111] mb-2">Contact Glenn</h1>
              <p className="text-[#555] mb-8">
                Reach me directly, any time — or use Secure Messages and I’ll reply there.
              </p>
              <div className="grid gap-4 sm:grid-cols-3 max-w-3xl">
                <a
                  href={`tel:${phone}`}
                  className="bg-[#1d3557] hover:bg-[#122947] text-white rounded-2xl p-6 text-center transition"
                >
                  <p className="text-3xl mb-2">📞</p>
                  <p className="font-black mc-mono text-sm uppercase">Call</p>
                  <p className="text-xs text-white/70 mt-1 mc-mono">{phone}</p>
                </a>
                <a
                  href={`sms:${phone}`}
                  className="bg-[#c65a2e] hover:bg-[#a84a24] text-white rounded-2xl p-6 text-center transition"
                >
                  <p className="text-3xl mb-2">💬</p>
                  <p className="font-black mc-mono text-sm uppercase">Text</p>
                  <p className="text-xs text-white/70 mt-1 mc-mono">{phone}</p>
                </a>
                <a
                  href={`mailto:${email}`}
                  className="bg-white border border-black/10 hover:bg-black/5 text-[#111] rounded-2xl p-6 text-center transition"
                >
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
