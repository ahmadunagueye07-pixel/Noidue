// POST /api/mobile/auth/dev — connexion de test par prénom, pour essayer
// Noidue sur deux téléphones avant d'avoir les comptes Apple / Google.
// Inexistante (404) sauf en développement local ou sur un serveur de test
// protégé par un code (voir dev-login.ts) ; jamais sur le vrai serveur.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/server/prisma';
import { makeRequestContext, withRequestContext } from '@/lib/server/observability/request-context';
import { devLogin, testCodeMatches } from '@/lib/server/noidue/dev-login';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { issueSession } from '@/lib/server/noidue/mobile-auth';

const Body = z.object({
  firstName: z.string().trim().min(1).max(40),
  code: z.string().max(64).optional(),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const mode = devLogin();
  if (mode.kind === 'off') return apiError('NOT_FOUND', 404);
  const ctx = makeRequestContext(req.headers);
  return withRequestContext(ctx, async () => {
    const body = await readBody(req, Body);
    if (!body) return apiError('INVALID_INPUT', 400);
    if (mode.kind === 'code' && !testCodeMatches(mode.code, body.code)) {
      return apiError('TEST_CODE_INVALID', 403);
    }
    const slug = body.firstName
      .normalize('NFD')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toLowerCase();
    if (!slug) return apiError('INVALID_INPUT', 400);
    const user = await prisma.user.upsert({
      where: { email: `dev+${slug}@noidue.test` },
      create: {
        email: `dev+${slug}@noidue.test`,
        emailVerifiedAt: new Date(),
        firstName: body.firstName,
        name: body.firstName,
      },
      update: {},
      select: { id: true, email: true, tokenVersion: true, firstName: true, status: true },
    });
    return NextResponse.json(await issueSession(user), { status: 200 });
  });
}
