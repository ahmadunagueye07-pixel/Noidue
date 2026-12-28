// GET /api/me/export — « Scarica i vostri ricordi » : un fichier JSON que
// l'app partage. Règle d'or : la réponse du partenaire seulement les jours
// où j'ai répondu aussi.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { exportData } from '@/lib/server/noidue/account';
import { coupleRoute } from '@/lib/server/noidue/couple-route';

export const GET = coupleRoute(async (_req, userId) => {
  const data = await exportData(userId);
  const day = data.exportedAt.slice(0, 10);
  return NextResponse.json(data, {
    headers: {
      'content-disposition': `attachment; filename="noidue-${day}.json"`,
      'cache-control': 'no-store',
    },
  });
});
