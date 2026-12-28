// PUT  /api/couple/projects — projets choisis au passo 3 d'Inizio (par type) ;
//      ne supprime que les ids listés dans `remove`.
// POST /api/couple/projects — « Aggiungi » dans Noi : un projet de plus.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { addProject, PROJECT_LIMITS, saveOnboardingProjects } from '@/lib/server/noidue/projects';

const Onboarding = z.object({
  projects: z
    .array(
      z.object({
        type: z.string(),
        title: z.string().max(PROJECT_LIMITS.title),
        targetLabel: z.string().max(PROJECT_LIMITS.label).optional(),
        firstStep: z.string().max(PROJECT_LIMITS.stepTitle).optional(),
      }),
    )
    .max(7),
  // Ids this form created earlier and then switched off: the only deletions.
  remove: z.array(z.string().max(64)).max(PROJECT_LIMITS.projects).optional(),
});

const NewProject = z.object({
  type: z.string(),
  title: z.string().max(PROJECT_LIMITS.title),
  targetLabel: z.string().max(PROJECT_LIMITS.label).nullish(),
  targetDate: z.string().max(10).nullish(),
  firstStep: z.string().max(PROJECT_LIMITS.stepTitle).nullish(),
  clientId: z.string().uuid().optional(),
});

export const PUT = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Onboarding);
  if (!body) return apiError('INVALID_INPUT', 400);
  return NextResponse.json(await saveOnboardingProjects(userId, body.projects, body.remove));
});

export const POST = coupleRoute(async (req, userId) => {
  const body = await readBody(req, NewProject);
  if (!body) return apiError('INVALID_INPUT', 400);
  return NextResponse.json(await addProject(userId, body), { status: 201 });
});
