// POST /api/console/notify/test — « Envoyer une alerte de test » : sur les
// canaux activés par cette personne, et on dit ce qui est vraiment parti.
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { sendTest } from '@/lib/server/noidue/admin/notify';
import { adminRoute } from '@/lib/server/noidue/admin/route';
import { apiError } from '@/lib/server/noidue/http';
import { prisma } from '@/lib/server/prisma';

export const POST = adminRoute(async (_req, admin) => {
  const profile = await prisma.adminProfile.findUnique({
    where: { userId: admin.userId },
    select: { lang: true },
  });
  const { phones, mail, tried } = await sendTest(
    admin.userId,
    profile?.lang === 'it' ? 'it' : 'fr',
  );
  if (tried === 0) return apiError('NO_CHANNEL', 409);
  if (phones === 0 && !mail) return apiError('NOT_SENT', 502);
  return NextResponse.json({ phones, mail });
});
