// /api/cron/push-drain — envoie les notifications Noidue en attente (chaque
// minute) : rattrape ce que l'envoi immédiat après une action n'a pas pu faire,
// et les alertes dont le premier message au porteur n'est pas parti.
// Vercel Cron appelle en GET ; POST accepté pour les appels manuels.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { verifyCronSecret } from '@/lib/server/cron/auth';
import { withLease } from '@/lib/server/leader-lease';
import { redis } from '@/lib/server/redis';
import { beat } from '@/lib/server/noidue/admin/heartbeat';
import { notifyAdmins } from '@/lib/server/noidue/admin/notify';
import { watched } from '@/lib/server/noidue/admin/watch';
import { drainPushJobs } from '@/lib/server/noidue/push-delivery';

const LEASE_TTL_MS = 120_000;

async function handle(req: NextRequest): Promise<NextResponse> {
  const fail = verifyCronSecret(req);
  if (fail) return fail;
  return watched(req, async () => {
    let result = { sent: 0, failed: 0, dead: 0 };
    await withLease(redis ?? undefined, 'push-drain', LEASE_TTL_MS, async () => {
      result = await drainPushJobs();
      await beat('push');
      await notifyAdmins();
    });
    return NextResponse.json(result);
  });
}

export const GET = handle;
export const POST = handle;
