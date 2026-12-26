// Progetti di vita (cahier §10) : nati in Inizio, vivono in Noi. Tappe con
// responsabile e scadenza, fondo comune, celebrazione con avviso al partner.
// Un id di un altro couple risponde sempre NOT_FOUND, mai 403.
import 'server-only';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { CoupleError, getCoupleState, PROJECT_TYPES } from './couple';
import { isCalendarDate } from './day';
import { sentBefore } from './once';
import { projectsInclude, toProjectDTO } from './project-dto';
import { initialSteps, VERSO } from './project-templates';
import { enqueuePush } from './push';
import type { CoupleState, LifeProjectDTO, ProjectType } from './types';

export const PROJECT_LIMITS = {
  projects: 12,
  steps: 30,
  title: 60,
  label: 60,
  stepTitle: 120,
  due: 30,
  maxCents: 100_000_000,
} as const;

export interface ProjectInput {
  type: string;
  title: string;
  targetLabel?: string | undefined;
  firstStep?: string | undefined;
}

export interface NewProjectInput {
  type: string;
  title: string;
  targetLabel?: string | null | undefined;
  targetDate?: string | null | undefined;
  firstStep?: string | null | undefined;
  /** The mark of this addition: sent again, it counts once (see `once.ts`). */
  clientId?: string | undefined;
}

export interface ProjectPatch {
  title?: string | undefined;
  targetLabel?: string | null | undefined;
  targetDate?: string | null | undefined;
  goalCents?: number | null | undefined;
  savedCents?: number | undefined;
  addCents?: number | undefined;
  discuss?: boolean | undefined;
  /** The mark of `addCents`. */
  clientId?: string | undefined;
}

export interface StepInput {
  title: string;
  ownerId?: string | null | undefined;
  dueLabel?: string | null | undefined;
  clientId?: string | undefined;
}

export interface StepPatch {
  title?: string | undefined;
  ownerId?: string | null | undefined;
  dueLabel?: string | null | undefined;
  done?: boolean | undefined;
}

interface Member {
  id: string;
  firstName: string | null;
}

interface Membership {
  coupleId: string;
  me: Member;
  partner: Member | null;
}

function invalid(): never {
  throw new CoupleError('INVALID_INPUT');
}

async function membership(userId: string): Promise<Membership> {
  const row = await prisma.coupleMember.findUnique({
    where: { userId },
    select: {
      coupleId: true,
      couple: {
        select: {
          closedAt: true,
          members: { select: { userId: true, user: { select: { firstName: true } } } },
        },
      },
    },
  });
  if (!row) throw new CoupleError('NO_COUPLE');
  if (row.couple.closedAt) throw new CoupleError('COUPLE_CLOSED');
  const members = row.couple.members.map((m) => ({ id: m.userId, firstName: m.user.firstName }));
  return {
    coupleId: row.coupleId,
    me: members.find((m) => m.id === userId)!,
    partner: members.find((m) => m.id !== userId) ?? null,
  };
}

function isType(t: string): t is ProjectType {
  return (PROJECT_TYPES as readonly string[]).includes(t);
}

function title(t: unknown, max: number): string {
  if (typeof t !== 'string') invalid();
  const v = t.trim();
  if (!v || v.length > max) invalid();
  return v;
}

function optional(t: unknown, max: number): string | null {
  if (t === null || t === undefined) return null;
  if (typeof t !== 'string') invalid();
  const v = t.trim();
  if (v.length > max) invalid();
  return v || null;
}

function cents(n: unknown, min: number): number {
  if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > PROJECT_LIMITS.maxCents)
    invalid();
  return n;
}

function owner(id: string | null | undefined, m: Membership): string | null {
  if (id === null || id === undefined) return null;
  if (id !== m.me.id && id !== m.partner?.id) invalid();
  return id;
}

async function projectDTO(id: string, coupleId: string): Promise<LifeProjectDTO> {
  const p = await prisma.lifeProject.findUniqueOrThrow({
    where: { id, coupleId },
    include: { steps: projectsInclude.include.steps },
  });
  return toProjectDTO(p);
}

function stepsCreate(type: ProjectType, firstStep?: string | null) {
  return {
    create: initialSteps(type, firstStep).map((t, position) => ({ title: t, position })),
  };
}

/**
 * Passo 3 of Inizio. Upsert by type: a project already there keeps its steps
 * and fund; a new one starts with its first step and the template.
 * Nothing is deleted unless named in `remove` — the ids this form created
 * itself and then switched off — so a partner saving the same step at the
 * same moment never erases the other's projects.
 */
export async function saveOnboardingProjects(
  userId: string,
  projects: ProjectInput[],
  remove: readonly string[] = [],
  now = new Date(),
): Promise<CoupleState & { created: string[] }> {
  if (projects.length > PROJECT_TYPES.length || remove.length > PROJECT_LIMITS.projects) invalid();
  const seen = new Set<string>();
  const clean = projects.map((p) => {
    if (!isType(p.type) || seen.has(p.type)) invalid();
    seen.add(p.type);
    return {
      type: p.type,
      title: title(p.title, PROJECT_LIMITS.title),
      targetLabel: optional(p.targetLabel, PROJECT_LIMITS.label),
      firstStep: optional(p.firstStep, PROJECT_LIMITS.stepTitle),
    };
  });
  const { coupleId } = await membership(userId);
  // Only these may ever be named in a later `remove` by this form: a project
  // of the same type the partner created first is updated, never claimed.
  const createdIds: string[] = [];
  await prisma.$transaction(async (tx) => {
    if (remove.length)
      await tx.lifeProject.deleteMany({
        where: { coupleId, id: { in: [...remove] }, type: { notIn: [...seen] } },
      });
    const existing = await tx.lifeProject.findMany({
      where: { coupleId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, type: true, firstStep: true },
    });
    const created = clean.filter((p) => !existing.some((e) => e.type === p.type)).length;
    if (existing.length + created > PROJECT_LIMITS.projects) invalid();
    for (const p of clean) {
      const match = existing.find((e) => e.type === p.type);
      const data = { title: p.title, targetLabel: p.targetLabel, firstStep: p.firstStep };
      if (match) {
        await tx.lifeProject.update({ where: { id: match.id }, data });
        await syncFirstStep(tx, match.id, match.firstStep, p.firstStep);
      } else {
        const made = await tx.lifeProject.create({
          data: { coupleId, type: p.type, ...data, steps: stepsCreate(p.type, p.firstStep) },
          select: { id: true },
        });
        createdIds.push(made.id);
      }
    }
  });
  return { ...(await getCoupleState(userId, now))!, created: createdIds };
}

/**
 * The form's « Primo passo » changed: rename the step it created, as long
 * as nobody ticked or edited it in Noi; a project born without one gets it
 * on top. Clearing the field never deletes a step.
 */
async function syncFirstStep(
  tx: Prisma.TransactionClient,
  projectId: string,
  before: string | null,
  after: string | null,
): Promise<void> {
  if (!after || before === after) return;
  const steps = await tx.projectStep.findMany({
    where: { projectId },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    select: { id: true, title: true, position: true, doneAt: true },
  });
  if (before) {
    const own = steps.find((s) => s.title === before);
    if (own && own.doneAt === null)
      await tx.projectStep.update({ where: { id: own.id }, data: { title: after } });
    return;
  }
  if (steps.length >= PROJECT_LIMITS.steps || steps.some((s) => s.title === after)) return;
  await tx.projectStep.create({
    data: { projectId, title: after, position: (steps[0]?.position ?? 0) - 1 },
  });
}

/** « Aggiungi » in Noi. */
export async function addProject(userId: string, input: NewProjectInput): Promise<LifeProjectDTO> {
  if (!isType(input.type)) invalid();
  const type = input.type;
  const data = {
    type,
    title: title(input.title, PROJECT_LIMITS.title),
    targetLabel: optional(input.targetLabel, PROJECT_LIMITS.label),
    targetDate: input.targetDate ?? null,
    firstStep: optional(input.firstStep, PROJECT_LIMITS.stepTitle),
  };
  if (data.targetDate !== null && !isCalendarDate(data.targetDate)) invalid();
  const { coupleId } = await membership(userId);
  const id = randomUUID();
  const first = await prisma.$transaction(async (tx) => {
    const before = await sentBefore(tx, userId, input.clientId, id);
    if (before) return before;
    if ((await tx.lifeProject.count({ where: { coupleId } })) >= PROJECT_LIMITS.projects) invalid();
    await tx.lifeProject.create({
      data: { id, coupleId, ...data, steps: stepsCreate(type, data.firstStep) },
    });
    return id;
  });
  return projectDTO(first, coupleId);
}

export async function updateProject(
  userId: string,
  id: string,
  patch: ProjectPatch,
): Promise<LifeProjectDTO> {
  const data: Prisma.LifeProjectUpdateManyMutationInput = {};
  if (patch.title !== undefined) data.title = title(patch.title, PROJECT_LIMITS.title);
  if (patch.targetLabel !== undefined)
    data.targetLabel = optional(patch.targetLabel, PROJECT_LIMITS.label);
  if (patch.targetDate !== undefined) {
    if (patch.targetDate !== null && !isCalendarDate(patch.targetDate)) invalid();
    data.targetDate = patch.targetDate;
  }
  if (patch.goalCents !== undefined)
    data.goalCents = patch.goalCents === null ? null : cents(patch.goalCents, 1);
  if (patch.savedCents !== undefined) data.savedCents = cents(patch.savedCents, 0);
  if (patch.discuss !== undefined) data.discuss = patch.discuss;

  const { coupleId } = await membership(userId);
  const where: Prisma.LifeProjectWhereInput = { id, coupleId };
  if (patch.addCents !== undefined) {
    if (patch.savedCents !== undefined) invalid();
    const add = cents(patch.addCents, 1);
    // One statement: two partners adding at once both count, and the fund
    // never passes the limit.
    data.savedCents = { increment: add };
    where.savedCents = { lte: PROJECT_LIMITS.maxCents - add };
  }
  await prisma.$transaction(async (tx) => {
    const mine = () => tx.lifeProject.count({ where: { id, coupleId } });
    if (patch.addCents !== undefined) {
      if (!(await mine())) throw new CoupleError('NOT_FOUND');
      if (await sentBefore(tx, userId, patch.clientId, id)) return;
    }
    const r = await tx.lifeProject.updateMany({ where, data });
    if (r.count === 0) throw new CoupleError((await mine()) ? 'INVALID_INPUT' : 'NOT_FOUND');
  });
  return projectDTO(id, coupleId);
}

export async function deleteProject(userId: string, id: string): Promise<void> {
  const { coupleId } = await membership(userId);
  const r = await prisma.lifeProject.deleteMany({ where: { id, coupleId } });
  if (r.count === 0) throw new CoupleError('NOT_FOUND');
}

export async function addStep(
  userId: string,
  projectId: string,
  input: StepInput,
): Promise<LifeProjectDTO> {
  const m = await membership(userId);
  const data = {
    title: title(input.title, PROJECT_LIMITS.stepTitle),
    ownerId: owner(input.ownerId, m),
    dueLabel: optional(input.dueLabel, PROJECT_LIMITS.due),
  };
  await prisma.$transaction(async (tx) => {
    const p = await tx.lifeProject.findFirst({
      where: { id: projectId, coupleId: m.coupleId },
      select: { _count: { select: { steps: true } } },
    });
    if (!p) throw new CoupleError('NOT_FOUND');
    if (await sentBefore(tx, userId, input.clientId, projectId)) return;
    if (p._count.steps >= PROJECT_LIMITS.steps) invalid();
    const last = await tx.projectStep.aggregate({
      where: { projectId },
      _max: { position: true },
    });
    await tx.projectStep.create({
      data: { projectId, ...data, position: (last._max.position ?? -1) + 1 },
    });
  });
  return projectDTO(projectId, m.coupleId);
}

/** `done: true` celebrates: the partner is told once per step, ever. */
export async function updateStep(
  userId: string,
  projectId: string,
  stepId: string,
  patch: StepPatch,
  now = new Date(),
): Promise<LifeProjectDTO> {
  const m = await membership(userId);
  const data: Prisma.ProjectStepUpdateInput = {};
  if (patch.title !== undefined) data.title = title(patch.title, PROJECT_LIMITS.stepTitle);
  if (patch.ownerId !== undefined) data.ownerId = owner(patch.ownerId, m);
  if (patch.dueLabel !== undefined) data.dueLabel = optional(patch.dueLabel, PROJECT_LIMITS.due);
  await prisma.$transaction(async (tx) => {
    const step = await tx.projectStep.findFirst({
      where: { id: stepId, projectId, project: { coupleId: m.coupleId } },
      select: { doneAt: true, project: { select: { type: true } } },
    });
    if (!step) throw new CoupleError('NOT_FOUND');
    const completes = patch.done === true && step.doneAt === null;
    if (completes) Object.assign(data, { doneAt: now, doneById: userId });
    if (patch.done === false) Object.assign(data, { doneAt: null, doneById: null });
    await tx.projectStep.update({ where: { id: stepId }, data });
    if (completes && m.partner)
      await enqueuePush(tx, {
        userId: m.partner.id,
        kind: 'project_step',
        dedupeKey: `step:${stepId}`,
        nome: m.me.firstName,
        vars: { verso: VERSO[step.project.type as ProjectType] ?? VERSO.ALTRO },
        scheduledAt: now,
      });
  });
  return projectDTO(projectId, m.coupleId);
}

export async function deleteStep(
  userId: string,
  projectId: string,
  stepId: string,
): Promise<LifeProjectDTO> {
  const { coupleId } = await membership(userId);
  const r = await prisma.projectStep.deleteMany({
    where: { id: stepId, projectId, project: { coupleId } },
  });
  if (r.count === 0) throw new CoupleError('NOT_FOUND');
  return projectDTO(projectId, coupleId);
}
