// POST /api/app/health — l'app dit combien de fois elle s'est ouverte et
// combien de fois elle s'est arrêtée d'un coup. Sans compte : un compte joint
// par erreur est ignoré. Des nombres, des versions et un nom technique.
export const runtime = 'nodejs';

import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { verifyCsrf } from '@/lib/server/auth';
import { recordHealth } from '@/lib/server/noidue/admin/app-health';
import { watched } from '@/lib/server/noidue/admin/watch';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { takeAppReport } from '@/lib/server/noidue/join-limit';

const Crash = z.object({
  app: z
    .string()
    .regex(/^\d{1,3}\.\d{1,3}\.\d{1,3}$/)
    .optional(),
  os: z
    .string()
    .regex(/^\d{1,3}(\.\d{1,3}){0,2}$/)
    .optional(),
  error: z
    .string()
    .regex(/^[A-Za-z][A-Za-z0-9_$.]{0,59}$/)
    .optional(),
});
const Report = z
  .object({
    id: z.string().uuid(),
    platform: z.enum(['android', 'ios']),
    sessions: z.number().int().min(0).max(500),
    crashes: z.array(Crash).max(20),
  })
  .refine((r) => r.sessions + r.crashes.length > 0);

export const POST = (req: NextRequest): Promise<NextResponse> =>
  watched(req, async () => {
    const csrf = verifyCsrf(req);
    if (csrf) return csrf;
    if ((await takeAppReport(req)).limited) return apiError('TOO_MANY_ATTEMPTS', 429);
    const report = await readBody(req, Report);
    if (!report) return apiError('INVALID_INPUT', 400);
    await recordHealth(report);
    return NextResponse.json({ ok: true });
  });
