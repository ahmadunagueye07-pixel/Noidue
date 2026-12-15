// /api/cron/couple-ritual — horloge du soir de Noidue (toutes les 5 minutes) :
// notification « La domanda di stasera » à l'heure du couple, relance de
// 22:30, rien après 23:30 ; météo du matin à l'heure choisie (optionnelle) ;
// puis envoi immédiat de la file.
// Vercel Cron appelle en GET ; POST accepté pour les appels manuels.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { verifyCronSecret } from '@/lib/server/cron/auth';
import { withLease } from '@/lib/server/leader-lease';
import { redis } from '@/lib/server/redis';
import { makeRequestContext, withRequestContext } from '@/lib/server/observability/request-context';
import { drainPushJobs, runMorningTick, runRitualTick } from '@/lib/server/noidue/push-delivery';

const LEASE_TTL_MS = 120_000;

async function handle(req: NextRequest): Promise<NextResponse> {
  const fail = verifyCronSecret(req);
  if (fail) return fail;
  const ctx = makeRequestContext(req.headers);
  return withRequestContext(ctx, async () => {
    let result = { ritual: 0, reminder: 0, morning: 0, sent: 0, failed: 0, dead: 0 };
    await withLease(redis ?? undefined, 'couple-ritual', LEASE_TTL_MS, async () => {
      const tick = await runRitualTick();
      const morning = await runMorningTick();
      const drain = await drainPushJobs();
      result = { ...tick, ...morning, ...drain };
    });
    return NextResponse.json(result);
  });
}

export const GET = handle;
export const POST = handle;
