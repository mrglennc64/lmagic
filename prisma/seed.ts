import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();

const phase1: Array<[string, string]> = [
  ['Global message', 'One clear message combining leadership and humanity'],
  ['Light brand positioning', 'Positioning foundation for the Love Is Magic brand'],
  ['Speaker page + booking page', 'Public speaker presence with a way to book you'],
  ['Signature talk structure', 'The keynote framework you speak from'],
  ['Press kit + testimonials system', 'Media-ready kit and a system for collecting testimonials'],
  ['Course starter pack', 'Module 0–1, exercises, reflections, meditations'],
  ['Video + audio assets', 'Intro video, avatar, scenic lesson'],
  ['Partial audiobook', 'First chapters of the Love Is Magic audiobook'],
  ['Book relaunch prep', 'Groundwork for the Love Is Magic relaunch'],
  ['90-day outreach plan', 'Structured outreach roadmap'],
  ['Weekly checkpoints', 'Standing weekly progress reviews'],
];

const phase2: Array<[string, string]> = [
  ['Monthly roadmap updates', 'Roadmap reviewed and refreshed every month'],
  ['Monthly content calendar', 'What gets published, where, and when'],
  ['Content production', 'Posts, scripts, audio/video drafts'],
  ['Full audiobook', 'Love Is Magic audiobook completed in full'],
  ['Book relaunch assets', 'Everything needed to relaunch the book'],
  ['Platform alignment', 'Courses, speaking, branding, social media on ONE platform'],
  ['Producer-level accountability', 'Weekly tasks + deadlines so things get done'],
  ['Sales execution guidance', 'Funnel, pricing, and sales support'],
  ['Monthly priority plan', 'What matters most each month'],
  ['One strategic call per month', 'Standing strategy session'],
];

async function main() {
  const count = await db.deliverable.count();
  if (count > 0) {
    console.log('Database already seeded — skipping.');
    return;
  }

  await db.deliverable.createMany({
    data: [
      ...phase1.map(([title, detail], i) => ({ phase: 1, title, detail, sortOrder: i })),
      ...phase2.map(([title, detail], i) => ({ phase: 2, title, detail, sortOrder: i })),
    ],
  });

  await db.update.create({
    data: {
      title: 'Welcome to your Love Is Magic portal',
      body: 'Christina — this is your window into everything happening on the Love Is Magic engagement. Here you can follow every Phase 1 deliverable as it moves to Done, read weekly progress updates, see your own tasks and deadlines, download documents, and message me directly. New updates land here every week.',
      pinned: true,
    },
  });

  await db.task.create({
    data: {
      title: 'Read the Brand Foundation & Execution Plan',
      note: 'The full plan is in the Documents section below.',
    },
  });

  console.log('Seeded Phase 1 + Phase 2 deliverables, welcome update, and first task.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
