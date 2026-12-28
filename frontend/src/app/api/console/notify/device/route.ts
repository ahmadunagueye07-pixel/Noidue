// PUT    /api/console/notify/device — ce navigateur recevra les alertes.
// DELETE /api/console/notify/device — il ne les recevra plus.
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { adminRoute, audit } from '@/lib/server/noidue/admin/route';
import { isPushEndpoint } from '@/lib/server/noidue/admin/web-push';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { prisma } from '@/lib/server/prisma';

const MAX_DEVICES = 10;

const Endpoint = z.string().max(1000).refine(isPushEndpoint);
const key = (length: number) =>
  z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/)
    .refine((s) => Buffer.from(s, 'base64url').length === length);
const Device = z.object({ endpoint: Endpoint, p256dh: key(65), auth: key(16) });

export const PUT = adminRoute(async (req, admin) => {
  const body = await readBody(req, Device);
  if (!body) return apiError('INVALID_INPUT', 400);
  const { endpoint, p256dh, auth } = body;
  const mine = { userId: admin.userId, p256dh, auth };
  const known = await prisma.adminDevice.findUnique({ where: { endpoint } });
  // The page sends it again at each visit: nothing new, nothing to write down.
  if (known?.userId === admin.userId && known.p256dh === p256dh && known.auth === auth)
    return NextResponse.json({ ok: true });
  await prisma.adminDevice.upsert({
    where: { endpoint },
    create: { endpoint, ...mine },
    update: mine,
  });
  const old = await prisma.adminDevice.findMany({
    where: { userId: admin.userId },
    orderBy: { createdAt: 'desc' },
    skip: MAX_DEVICES,
    select: { id: true },
  });
  if (old.length > 0)
    await prisma.adminDevice.deleteMany({ where: { id: { in: old.map((d) => d.id) } } });
  await audit(req, admin.userId, 'console.notify.phone_on');
  return NextResponse.json({ ok: true });
});

export const DELETE = adminRoute(async (req, admin) => {
  const body = await readBody(req, z.object({ endpoint: Endpoint }));
  if (!body) return apiError('INVALID_INPUT', 400);
  const { count } = await prisma.adminDevice.deleteMany({
    where: { endpoint: body.endpoint, userId: admin.userId },
  });
  if (count > 0) await audit(req, admin.userId, 'console.notify.phone_off');
  return NextResponse.json({ ok: true });
});
