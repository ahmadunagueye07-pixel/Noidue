// POST /api/console/session/touch — un geste sur la page : la session reste
// ouverte 30 minutes de plus (l'enveloppe s'en charge). 401 si elle est fermée.
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { adminRoute } from '@/lib/server/noidue/admin/route';

export const POST = adminRoute(async () => NextResponse.json({ ok: true }));
