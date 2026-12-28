// PUT /api/console/notify — « Être prévenu » : l'e-mail, et quelles alertes.
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { mailReady } from '@/lib/server/noidue/admin/notify';
import { adminRoute, audit } from '@/lib/server/noidue/admin/route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { prisma } from '@/lib/server/prisma';

const Body = z
  .object({ mail: z.boolean().optional(), level: z.enum(['CRIT', 'WARN', 'ALL']).optional() })
  .refine((b) => b.mail !== undefined || b.level !== undefined);

export const PUT = adminRoute(async (req, admin) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  if (body.mail && !mailReady()) return apiError('MAIL_NOT_READY', 409);
  await prisma.adminProfile.update({
    where: { userId: admin.userId },
    data: {
      ...(body.mail === undefined ? {} : { notifyMail: body.mail }),
      ...(body.level === undefined ? {} : { notifyLevel: body.level }),
    },
  });
  await audit(req, admin.userId, 'console.notify.update', undefined, body);
  return NextResponse.json({ ok: true });
});
