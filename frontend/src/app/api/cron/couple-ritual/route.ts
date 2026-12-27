// /api/cron/couple-ritual — horloge du soir de Noidue (toutes les 5 minutes) :
// notification « La domanda di stasera » à l'heure du couple, relance de
// 22:30, rien après 23:30 ; météo du matin à l'heure choisie (optionnelle) ;
// la veille d'une date du couple, un rappel entre 10:00 et 12:00 ;
// effacement des espaces fermés depuis plus de 30 jours et des notifications
// traitées depuis plus de 30 jours, et des marques d'ajout de plus de deux
// jours ; envoi immédiat de la file ; puis les fichiers à effacer (envois
// abandonnés, souvenirs, espaces supprimés) ; enfin le relevé des compteurs
// anonymes de l'administration. Son passage est noté : si elle s'arrête,
// l'administration le dit (admin/heartbeat.ts).
// Vercel Cron appelle en GET ; POST accepté pour les appels manuels.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { verifyCronSecret } from '@/lib/server/cron/auth';
import { withLease } from '@/lib/server/leader-lease';
import { redis } from '@/lib/server/redis';
import { purgeClosedCouples } from '@/lib/server/noidue/account';
import { refreshCounters } from '@/lib/server/noidue/admin/counters';
import { beat } from '@/lib/server/noidue/admin/heartbeat';
import { watched } from '@/lib/server/noidue/admin/watch';
import { runDatesTick } from '@/lib/server/noidue/couple-dates';
import { purgeExpiredUploads } from '@/lib/server/noidue/memories';
import { purgeOldMarks } from '@/lib/server/noidue/once';
import {
  drainPushJobs,
  purgeOldPushJobs,
  runMorningTick,
  runRitualTick,
} from '@/lib/server/noidue/push-delivery';
import { drainStoragePurges } from '@/lib/server/noidue/storage-purge';

const LEASE_TTL_MS = 120_000;

async function handle(req: NextRequest): Promise<NextResponse> {
  const fail = verifyCronSecret(req);
  if (fail) return fail;
  return watched(req, async () => {
    let result = {
      ritual: 0,
      reminder: 0,
      morning: 0,
      dates: 0,
      purged: 0,
      forgotten: 0,
      sent: 0,
      failed: 0,
      dead: 0,
      uploads: 0,
      files: 0,
    };
    await withLease(redis ?? undefined, 'couple-ritual', LEASE_TTL_MS, async () => {
      const tick = await runRitualTick();
      const morning = await runMorningTick();
      const dates = await runDatesTick();
      const purged = await purgeClosedCouples();
      const forgotten = (await purgeOldPushJobs()) + (await purgeOldMarks());
      const uploads = await purgeExpiredUploads();
      const drain = await drainPushJobs();
      await beat('evening');
      // Deleting files can wait, notifications cannot.
      const files = await drainStoragePurges();
      await refreshCounters();
      result = { ...tick, ...morning, ...dates, purged, forgotten, ...drain, uploads, files };
    });
    return NextResponse.json(result);
  });
}

export const GET = handle;
export const POST = handle;
