// Il vostro percorso : la semaine en cours du couple, créée au premier passage
// (un thème choisi d'après ses projets), et l'étape du soir, partagée par les
// deux : un seul « Fatta stasera, insieme » suffit.
import 'server-only';
import { prisma } from '@/lib/server/prisma';
import { loadCoupleContext } from './couple';
import { addDays, coupleDay, daysBetween } from './day';
import {
  FIRST_THEME,
  isJourneyTheme,
  JOURNEY_DAYS,
  journeySteps,
  journeyTitle,
  nextTheme,
  type JourneyTheme,
} from './journey-content';
import { enqueuePush } from './push';
import { RitualError } from './ritual-error';
import type { JourneyDTO, ProjectType } from './types';

/** « La frase che vi portate » : one short sentence. */
export const JOURNEY_PHRASE_MAX = 200;

interface JourneyRow {
  id: string;
  theme: string;
  startDay: string;
  doneDays: number[];
  phrase: string | null;
}

const SELECT = { id: true, theme: true, startDay: true, doneDays: true, phrase: true } as const;

function themeOf(row: Pick<JourneyRow, 'theme'>): JourneyTheme {
  return isJourneyTheme(row.theme) ? row.theme : FIRST_THEME;
}

async function projectTypes(coupleId: string): Promise<ProjectType[]> {
  const rows = await prisma.lifeProject.findMany({
    where: { coupleId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { type: true },
  });
  return rows.map((r) => r.type as ProjectType);
}

/** Every journey of the couple up to `day`, oldest first, and their projects. */
async function journeysUntil(
  coupleId: string,
  day: string,
): Promise<{ rows: JourneyRow[]; types: ProjectType[] }> {
  const [rows, types] = await Promise.all([
    prisma.journey.findMany({
      where: { coupleId, startDay: { lte: day } },
      orderBy: { startDay: 'asc' },
      select: SELECT,
    }),
    projectTypes(coupleId),
  ]);
  return { rows, types };
}

/**
 * The theme of the week `day` belongs to. Reads only: the evening's question
 * follows it, even when nobody has opened Oggi yet and the journey itself has
 * not started.
 */
export async function journeyThemeOn(coupleId: string, day: string): Promise<JourneyTheme> {
  const { rows, types } = await journeysUntil(coupleId, day);
  const last = rows[rows.length - 1];
  if (last && daysBetween(last.startDay, day) < JOURNEY_DAYS) return themeOf(last);
  return nextTheme(
    rows.map((r) => r.theme),
    types,
  ).theme;
}

/** This week's journey, started today when the last one is over. */
async function currentJourney(
  coupleId: string,
  today: string,
): Promise<{ row: JourneyRow; done: JourneyRow[]; types: ProjectType[] }> {
  const { rows, types } = await journeysUntil(coupleId, today);
  const last = rows[rows.length - 1];
  if (last && daysBetween(last.startDay, today) < JOURNEY_DAYS)
    return { row: last, done: rows, types };
  const { theme } = nextTheme(
    rows.map((r) => r.theme),
    types,
  );
  // Two phones opening Oggi together start the same journey: one row per day.
  await prisma.journey.createMany({
    data: [{ coupleId, theme, startDay: today, doneDays: [] }],
    skipDuplicates: true,
  });
  const row = await prisma.journey.findUniqueOrThrow({
    where: { coupleId_startDay: { coupleId, startDay: today } },
    select: SELECT,
  });
  return { row, done: [...rows, row], types };
}

function toDto(
  row: JourneyRow,
  today: string,
  done: JourneyRow[],
  types: ProjectType[],
): JourneyDTO {
  const theme = themeOf(row);
  const next = nextTheme(
    done.map((r) => r.theme),
    types,
  );
  return {
    theme,
    title: journeyTitle(theme),
    startDay: row.startDay,
    dayIndex: Math.min(Math.max(daysBetween(row.startDay, today), 0), JOURNEY_DAYS - 1),
    doneDays: [...new Set(row.doneDays)]
      .filter((d) => d >= 0 && d < JOURNEY_DAYS)
      .sort((a, b) => a - b),
    steps: journeySteps(theme, done.filter((r) => r.id !== row.id && themeOf(r) === theme).length),
    phrase: row.phrase,
    next: {
      title: journeyTitle(next.theme),
      startDay: addDays(row.startDay, JOURNEY_DAYS),
      fromProject: next.fromProject,
    },
  };
}

export async function journeyFor(coupleId: string, today: string): Promise<JourneyDTO> {
  const { row, done, types } = await currentJourney(coupleId, today);
  return toDto(row, today, done, types);
}

/**
 * « Fatta stasera, insieme » : tonight's step, for both. Marking it again is
 * harmless. On the last evening, the couple may keep one sentence.
 */
export async function markJourneyStep(
  userId: string,
  input: { phrase?: string | undefined },
  now = new Date(),
): Promise<JourneyDTO> {
  const { couple, partnerId } = await loadCoupleContext(userId);
  const today = coupleDay(now, couple.timezone);
  const { row } = await currentJourney(couple.id, today);
  const index = daysBetween(row.startDay, today);
  let phrase: string | null | undefined;
  if (input.phrase !== undefined) {
    const p = input.phrase.trim();
    if (index !== JOURNEY_DAYS - 1 || p.length > JOURNEY_PHRASE_MAX)
      throw new RitualError('INVALID_INPUT');
    phrase = p || null;
  }
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { firstName: true } });
  await prisma.$transaction(async (tx) => {
    // Atomic: two taps, or both partners at once, add the evening only once.
    const added = await tx.$executeRaw`
      UPDATE "Journey" SET "doneDays" = array_append("doneDays", ${index})
      WHERE "id" = ${row.id} AND NOT (${index} = ANY("doneDays"))`;
    // The sentence goes with the tap that marks the evening, never a later one:
    // a partner's stale screen cannot replace what the couple already kept.
    if (phrase !== undefined && added === 1)
      await tx.journey.update({ where: { id: row.id }, data: { phrase } });
    if (added === 1)
      await enqueuePush(tx, {
        userId: partnerId,
        kind: 'journey_step',
        dedupeKey: `journey:${row.id}:${index}`,
        nome: me?.firstName ?? null,
        scheduledAt: now,
      });
  });
  return journeyFor(couple.id, today);
}
