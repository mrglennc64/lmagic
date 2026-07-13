// One-off migration after `prisma db push`: remap old statuses, seed dependencies.
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();

async function main() {
  const s1 = await db.deliverable.updateMany({
    where: { status: 'done' },
    data: { status: 'completed' },
  });
  const s2 = await db.deliverable.updateMany({
    where: { status: 'in_review' },
    data: { status: 'review_needed' },
  });
  console.log(`status remap: done→completed ${s1.count}, in_review→review_needed ${s2.count}`);

  // Dependency map from the production plan
  const deps: Array<[string, string]> = [
    ['Speaker page + booking page', 'Light brand positioning'],
    ['Signature talk structure', 'Global message'],
    ['Course starter pack', 'Signature talk structure'],
  ];
  for (const [child, parent] of deps) {
    const p = await db.deliverable.findFirst({ where: { title: parent } });
    const c = await db.deliverable.findFirst({ where: { title: child } });
    if (p && c && !c.dependsOnId) {
      await db.deliverable.update({ where: { id: c.id }, data: { dependsOnId: p.id } });
      console.log(`dependency: "${child}" ← "${parent}"`);
    }
  }

  await db.activityLog.create({
    data: { actor: 'system', action: 'Portal upgraded: statuses, subtasks, dependencies, activity log enabled' },
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
