export function Star({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M24 8 L27 21 L40 24 L27 27 L24 40 L21 27 L8 24 L21 21 Z"
        fill="#C65A2E"
        stroke="none"
      />
    </svg>
  );
}

export const STATUS_META: Record<string, { label: string; className: string }> = {
  not_started: { label: 'Not started', className: 'bg-cream-dark text-navy-soft' },
  in_progress: { label: 'In progress', className: 'bg-ember/15 text-ember' },
  in_review: { label: 'In review', className: 'bg-navy/10 text-navy' },
  done: { label: 'Done', className: 'bg-navy text-cream' },
};

export function StatusPill({ status }: { status: string }) {
  const meta = STATUS_META[status] ?? STATUS_META.not_started;
  return (
    <span
      className={`smallcaps inline-block rounded-full px-3 py-1 text-[10px] font-bold ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

const dateFmt = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});

const dateTimeFmt = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

export function formatDate(d: Date) {
  return dateFmt.format(d);
}

export function formatDateTime(d: Date) {
  return dateTimeFmt.format(d);
}

export function formatBytes(n: number) {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="font-display text-2xl text-navy border-b-2 border-navy pb-2 mb-5">
      {children}
    </h2>
  );
}
