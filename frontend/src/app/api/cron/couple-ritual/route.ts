// /api/cron/couple-ritual — horloge du soir de Noidue (toutes les 5 minutes) :
// notification « La domanda di stasera » à l'heure du couple, relance de
// 22:30, rien après 23:30 ; météo du matin à l'heure choisie (optionnelle) ;
// effacement des espaces fermés depuis plus de 30 jours et des notifications
// traitées depuis plus de 30 jours ; puis envoi immédiat de la file.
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
import { purgeClosedCouples } from '@/lib/server/noidue/account';
import {
  drainPushJobs,
  purgeOldPushJobs,
  runMorningTick,
  runRitualTick,
} from '@/lib/server/noidue/push-delivery';

const LEASE_TTL_MS = 120_000;

async function handle(req: NextRequest): Promise<NextResponse> {
  const fail = verifyCronSecret(req);
  if (fail) return fail;
  const ctx = makeRequestContext(req.headers);
  return withRequestContext(ctx, async () => {
    let result = {
      ritual: 0,
      reminder: 0,
      morning: 0,
      purged: 0,
      forgotten: 0,
      sent: 0,
      failed: 0,
      dead: 0,
    };
    await withLease(redis ?? undefined, 'couple-ritual', LEASE_TTL_MS, async () => {
      const tick = await runRitualTick();
      const morning = await runMorningTick();
      const purged = await purgeClosedCouples();
      const forgotten = await purgeOldPushJobs();
      const drain = await drainPushJobs();
      result = { ...tick, ...morning, purged, forgotten, ...drain };
    });
    return NextResponse.json(result);
  });
}

export const GET = handle;
export const POST = handle;
