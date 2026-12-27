// Le pouls des deux tâches programmées. Chacune note son passage ; quand l'une
// se tait, le premier passage de l'autre, ou de n'importe quel couple dans
// l'app, le remarque (voir watch.ts).
import 'server-only';
import { prisma } from '@/lib/server/prisma';
import { noteAlert } from './alerts';
import { stageOf } from './entry';

const MINUTE = 60_000;
/** How long each one may stay silent: three runs, and ten. */
const SILENCE = { evening: 15 * MINUTE, push: 10 * MINUTE };
export type Clock = keyof typeof SILENCE;

export async function beat(name: Clock, now = new Date()): Promise<void> {
  await prisma.heartbeat.upsert({
    where: { name },
    create: { name, at: now },
    update: { at: now },
  });
}

export async function checkClocks(now = new Date()): Promise<void> {
  // Vercel runs the scheduled tasks on the real server only.
  if (stageOf().trial) return;
  const last = new Map((await prisma.heartbeat.findMany()).map((h) => [h.name, h.at]));
  for (const job of Object.keys(SILENCE) as Clock[]) {
    const at = last.get(job);
    // Never seen: this look is where the wait starts.
    if (!at)
      await prisma.heartbeat.createMany({ data: [{ name: job, at: now }], skipDuplicates: true });
    else if (now.getTime() - at.getTime() > SILENCE[job])
      await noteAlert('clock', { job }, { since: at, once: true, now });
  }
}
