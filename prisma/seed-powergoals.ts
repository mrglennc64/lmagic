import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();

// Phase 6 — Power Goals LIVE launch.
// Additive and idempotent: skips if phase 6 already has rows, so it is safe
// to run against the live database more than once.

type Item = {
  title: string;
  detail: string;
  status?: string; // not_started | in_progress | waiting_christina | waiting_glenn | review_needed | completed
  assignedTo?: string; // glenn | christina | external
  subtasks?: string[];
};

const phase6: Item[] = [
  {
    title: 'Agreement & payment',
    detail: 'Signed agreement and the €2,500 launch fee. Work begins once payment arrives.',
    status: 'waiting_christina',
    assignedTo: 'christina',
    subtasks: ['Agreement signed', 'Invoice NSS-2026-003 paid'],
  },
  {
    title: 'Your email list',
    detail: 'The list as a spreadsheet, so it can be cleaned and prepared for sending.',
    status: 'waiting_christina',
    assignedTo: 'christina',
    subtasks: [
      'List file received',
      'Original platform confirmed',
      'Sign-up dates / source columns checked',
      'Previous unsubscribes identified',
    ],
  },
  {
    title: 'The dates',
    detail: 'Masterclass day and time, enrolment close, and the four programme call slots.',
    status: 'waiting_christina',
    assignedTo: 'christina',
    subtasks: [
      'Masterclass date & time',
      'Enrolment closes',
      'Programme calls 1–4 scheduled',
      'Dates stamped across all documents',
    ],
  },
  {
    title: 'Your materials',
    detail: 'The pieces only you can supply for the class and the programme.',
    status: 'waiting_christina',
    assignedTo: 'christina',
    subtasks: [
      'Current photograph',
      'Your "borrowed goal" story for the masterclass',
      'Power Goals Workbook (2026 edition)',
      'Templates & weekly accountability sheets',
      'Short bio',
    ],
  },
  {
    title: 'Accounts in your name',
    detail: 'Email platform, Zoom Webinar and Stripe — opened by you, operated by me.',
    status: 'waiting_christina',
    assignedTo: 'christina',
    subtasks: [
      'Email sending platform',
      'Zoom Webinar licence',
      'Stripe account live',
      'Website DNS access granted',
    ],
  },
  {
    title: 'List preparation',
    detail: 'Cleaning, verification and segmentation so your emails reach real inboxes.',
    subtasks: [
      'De-duplicate and normalise',
      'Remove role accounts and invalid addresses',
      'Paid verification pass',
      'Segment by recency',
      'Import to sending platform',
    ],
  },
  {
    title: 'Sending domain set up',
    detail: 'Authentication so your emails land in inboxes rather than spam folders.',
    subtasks: ['SPF', 'DKIM', 'DMARC', 'One-click unsubscribe', 'Test send'],
  },
  {
    title: 'Registration page',
    detail: 'The masterclass sign-up page, hosted and linked from your Power Goals site.',
    subtasks: ['Copy written', 'Page built and live', 'Form wired to email platform', 'Zoom registration connected'],
  },
  {
    title: 'Sales page & checkout',
    detail: 'The Power Goals LIVE sales page and the payment flow behind it.',
    subtasks: ['Sales page written', 'Page built and live', 'Checkout live', '3 × €100 instalment option'],
  },
  {
    title: 'The email campaign',
    detail: 'Every email written for you — reconnection through to enrolment close.',
    subtasks: [
      'Reconnection emails (2)',
      'Masterclass invitations (5)',
      'Show-up sequence',
      'Post-masterclass sales sequence',
      'Enrolment-close sequence',
    ],
  },
  {
    title: 'Sending the campaign',
    detail: 'Sent gradually, a few hundred at a time, watching the numbers between batches.',
    subtasks: ['Batch 1 — 500', 'Batch 2 — 1,000', 'Batch 3 — 2,000', 'Batch 4 — 3,500', 'Remainder'],
  },
  {
    title: 'Masterclass playbook',
    detail: 'Your 90 minutes scripted line by line, including the invitation at the end.',
    subtasks: ['Playbook delivered', 'Walk-through call with you', 'Zoom Webinar configured', 'Rehearsal'],
  },
  {
    title: 'The masterclass',
    detail: 'You teach the free live hour. I run the room, the chat and the recording.',
    assignedTo: 'christina',
    subtasks: ['Class delivered', 'Replay page live', 'Sales sequence opens', 'Enrolment closed'],
  },
  {
    title: 'Power Goals LIVE runs',
    detail: 'Four weekly calls. You teach; I handle every technical part.',
    assignedTo: 'christina',
    subtasks: [
      'Week 1 — Clarity',
      'Week 2 — Alignment',
      'Week 3 — Momentum',
      'Week 4 — Integration',
    ],
  },
  {
    title: 'Handover & results',
    detail: 'Everything transferred to you, plus the numbers that price the next launch.',
    subtasks: [
      'Pages, copy and sequences handed over',
      'Testimonials collected',
      'Registrations / attendance / conversion recorded',
      'Working copies of your list deleted',
    ],
  },
];

async function main() {
  const existing = await db.deliverable.count({ where: { phase: 6 } });
  if (existing > 0) {
    console.log(`Phase 6 already has ${existing} deliverables — skipping.`);
    return;
  }

  for (let i = 0; i < phase6.length; i++) {
    const item = phase6[i];
    const d = await db.deliverable.create({
      data: {
        phase: 6,
        title: item.title,
        detail: item.detail,
        status: item.status ?? 'not_started',
        assignedTo: item.assignedTo ?? 'glenn',
        sortOrder: i,
      },
    });
    if (item.subtasks?.length) {
      await db.subtask.createMany({
        data: item.subtasks.map((title: string, j: number) => ({
          deliverableId: d.id,
          title,
          sortOrder: j,
        })),
      });
    }
  }

  await db.activityLog.create({
    data: { actor: 'system', action: 'Added Phase 6 — Power Goals LIVE' },
  });

  console.log(`Seeded ${phase6.length} Power Goals LIVE deliverables.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
