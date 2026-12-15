// PUT /api/couple/projects — projets de vie choisis au passo 3 d'Inizio.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { replaceProjects } from '@/lib/server/noidue/couple';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';

const Body = z.object({
  projects: z
    .array(
      z.object({
        type: z.string(),
        title: z.string().max(60),
        targetLabel: z.string().max(60).optional(),
        firstStep: z.string().max(200).optional(),
      }),
    )
    .max(7),
});

export const PUT = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  return NextResponse.json(await replaceProjects(userId, body.projects));
});
