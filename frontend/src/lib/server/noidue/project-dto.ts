// Forme JSON d'un projet de vie et de ses tappe, partagée par couple.ts et projects.ts.
import type { LifeProject, Prisma, ProjectStep } from '@prisma/client';
import type { LifeProjectDTO, ProjectType } from './types';

/** Projects in creation order, each with its steps in their order. */
export const projectsInclude = {
  orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  include: { steps: { orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] } },
} satisfies Prisma.Couple$projectsArgs;

export function toProjectDTO(p: LifeProject & { steps: ProjectStep[] }): LifeProjectDTO {
  return {
    id: p.id,
    type: p.type as ProjectType,
    title: p.title,
    targetLabel: p.targetLabel,
    firstStep: p.firstStep,
    targetDate: p.targetDate,
    goalCents: p.goalCents,
    savedCents: p.savedCents,
    discuss: p.discuss,
    steps: p.steps.map((s) => ({
      id: s.id,
      title: s.title,
      ownerId: s.ownerId,
      dueLabel: s.dueLabel,
      done: s.doneAt !== null,
    })),
  };
}
