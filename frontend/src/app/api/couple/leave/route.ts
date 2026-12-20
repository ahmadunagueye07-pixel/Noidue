// POST /api/couple/leave — « Esci dallo spazio di coppia ».
// Avec un partenaire : l'espace se ferme, archivé 30 jours, il est prévenu
// sans détails. Seul dans l'espace : l'espace est effacé (« ricomincia »).
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { leaveCouple } from '@/lib/server/noidue/account';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { sendPendingSoon } from '@/lib/server/noidue/push-delivery';
import { drainSoon } from '@/lib/server/noidue/storage-purge';

export const POST = coupleRoute(async (_req, userId) => {
  await leaveCouple(userId);
  await sendPendingSoon();
  // Photos and videos of an erased space leave the storage right after.
  drainSoon();
  return new NextResponse(null, { status: 204 });
});
