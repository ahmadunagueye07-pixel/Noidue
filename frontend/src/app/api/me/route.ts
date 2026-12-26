// DELETE /api/me — « Elimina il mio account », body `{ "confirm": true }`.
// Efface le compte et les données du couple ; le partenaire est prévenu.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { deleteAccount } from '@/lib/server/noidue/account';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { sendPendingSoon } from '@/lib/server/noidue/push-delivery';
import { drainSoon } from '@/lib/server/noidue/storage-purge';

const Body = z.object({ confirm: z.literal(true) });

export const DELETE = coupleRoute(async (req, userId) => {
  if (!(await readBody(req, Body))) return apiError('CONFIRM_REQUIRED', 400);
  await deleteAccount(userId);
  await sendPendingSoon();
  // Photos and videos of an erased space leave the storage right after.
  drainSoon();
  return new NextResponse(null, { status: 204 });
});
