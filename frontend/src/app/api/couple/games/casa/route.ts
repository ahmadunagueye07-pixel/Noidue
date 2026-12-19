// GET  /api/couple/games/casa — la dernière partie de Casa dei sogni (ou null).
// POST /api/couple/games/casa — « Iniziamo » : la partie en cours, ou une nouvelle.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { getCasa, startCasa } from '@/lib/server/noidue/games';

const noStore = { headers: { 'cache-control': 'no-store' } };

export const GET = coupleRoute(async (_req, userId) =>
  NextResponse.json(await getCasa(userId), noStore),
);

export const POST = coupleRoute(async (_req, userId) =>
  NextResponse.json(await startCasa(userId), noStore),
);
