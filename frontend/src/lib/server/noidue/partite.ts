// Les parties à deux des Giochi. Règle d'or, la même que Domanda : chacun joue
// toute sa part en secret, à son rythme, puis les deux s'ouvrent ensemble.
// Personne n'attend devant une roue : on peut fermer, l'autre est prévenu.
import 'server-only';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { getQuestion } from './content';
import { loadCoupleContext, type CoupleContext } from './couple';
import { coupleDay } from './day';
import { markDay } from './day-record';
import { GameError, isPremium } from './game-access';
import { getGame } from './games-content';
import {
  drawItems,
  hasSecondStep,
  itemsOf,
  readDeck,
  RULES,
  type CasaItem,
  type Deck,
  type GameRules,
  type PartitaKind,
  type PromptItem,
  type QuantoItem,
  type ScegliItem,
} from './games-decks';
import { enqueuePush } from './push';
import type {
  GiochiDTO,
  NoidueExport,
  PartitaDTO,
  PartitaPartDTO,
  PartitaRoundDTO,
  PartitaState,
} from './types';

/** A game nobody ended for two weeks makes room for a new one. */
export const PARTITA_FRESH_MS = 14 * 86_400_000;

export const PARTITA_LIMITS = {
  /** Il complimento. */
  text: 500,
  /** Parole dolci. */
  word: 24,
  /** Due verità e una bugia. */
  sentence: 140,
  /** Desideri. */
  wish: 160,
  strokes: 300,
  /** Numbers in a whole drawing (two per point). */
  numbers: 12_000,
  /** Side of the square a drawing is made in. */
  side: 1000,
} as const;

/** What a person seals. Which fields are needed depends on the game. */
export interface PartInput {
  choices?: number[] | undefined;
  texts?: string[] | undefined;
  /** Due verità e una bugia: which of the three is false. */
  lie?: number | undefined;
  drawing?: number[][] | undefined;
}

const sessionSelect = {
  id: true,
  gameId: true,
  deck: true,
  startedAt: true,
  finishedAt: true,
  picks: { select: { userId: true, round: true, choice: true, text: true } },
} satisfies Prisma.GameSessionSelect;
type SessionRow = Prisma.GameSessionGetPayload<{ select: typeof sessionSelect }>;

type Item = QuantoItem & ScegliItem & CasaItem & PromptItem;
interface Partita {
  row: SessionRow;
  rules: GameRules;
  deck: Deck;
  items: Item[];
}

/** Null for a game from before 26/12/2026, or with a card this server does not know. */
function readPartita(row: SessionRow): Partita | null {
  const deck = readDeck(row.deck);
  const items = deck && itemsOf<Item>(row.gameId, deck);
  return items ? { row, rules: RULES[row.gameId]!, deck, items } : null;
}

async function loadPartita(ctx: CoupleContext, id: string): Promise<Partita> {
  const row = await prisma.gameSession.findFirst({
    where: { id, coupleId: ctx.couple.id },
    select: sessionSelect,
  });
  const p = row && readPartita(row);
  if (!p) throw new GameError('NOT_FOUND');
  return p;
}

function lock(tx: Prisma.TransactionClient, key: string): Promise<number> {
  return tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
}

const pickOf = (p: Partita, userId: string, round: number) =>
  p.row.picks.find((x) => x.userId === userId && x.round === round);

// ── What each person sees ──────────────────────────────────────────────────

/** « Chi ami » : grammatical wherever the texts say {nome}, when no name is known. */
function withName(text: string, name: string | null | undefined): string {
  const nome = name?.trim() || 'chi ami';
  const filled = text.replaceAll('{nome}', nome);
  return filled.charAt(0).toUpperCase() + filled.slice(1);
}

function partOf(p: Partita, userId: string): PartitaPartDTO | null {
  const first = pickOf(p, userId, 0);
  if (!first) return null;
  if (p.rules.kind === 'choices')
    return { choices: p.items.map((_, r) => pickOf(p, userId, r)?.choice ?? 0) };
  const value = JSON.parse(first.text ?? '[]') as unknown;
  return p.rules.kind === 'drawing'
    ? { drawing: value as number[][] }
    : { texts: value as string[] };
}

/** A past evening both answered, for the first card of « Ricordi a sorpresa ». */
async function quotesRound(ctx: CoupleContext, day: string): Promise<PartitaRoundDTO | null> {
  const coupleId = ctx.couple.id;
  const [question, answers, numero] = await Promise.all([
    prisma.dailyQuestion.findUnique({ where: { coupleId_day: { coupleId, day } } }),
    prisma.answer.findMany({ where: { coupleId, day } }),
    prisma.dailyQuestion.count({ where: { coupleId, day: { lte: day } } }),
  ]);
  const q = question ? getQuestion(question.questionId) : undefined;
  const mine = answers.find((a) => a.userId === ctx.userId);
  const theirs = answers.find((a) => a.userId === ctx.partnerId);
  // Both answers exist by construction; checked again, never one without the other.
  if (!q || !mine || !theirs) return null;
  return {
    title: `N° ${numero} · ${q.tema}`,
    text: q.testo,
    quotes: { mine: mine.text, partner: theirs.text },
  };
}

function roundsOf(p: Partita, me: string, partnerName: string | null): PartitaRoundDTO[] {
  return p.items.map((item, i) => {
    switch (p.row.gameId) {
      case 'quanto': {
        // Even rounds are about the one who started, odd ones about the other.
        const mine = (p.deck.first === me) === (i % 2 === 0);
        return {
          text: mine ? item.io : withName(item.tu, partnerName),
          opts: item.opts,
          about: mine ? 'ME' : 'PARTNER',
        };
      }
      case 'scegli':
        return { text: 'Cosa scegli?', opts: [item.a, item.b] };
      case 'casa':
        return { title: item.title, short: item.short, text: item.q, opts: item.opts };
      default:
        return {
          text: withName(item.text, partnerName),
          ...(item.seconds ? { seconds: item.seconds } : {}),
        };
    }
  });
}

async function toDTO(ctx: CoupleContext, p: Partita): Promise<PartitaDTO> {
  const { row, rules } = p;
  const partner = await prisma.user.findUnique({
    where: { id: ctx.partnerId },
    select: { firstName: true },
  });
  const rounds = roundsOf(p, ctx.userId, partner?.firstName ?? null);
  if (p.deck.day) {
    const memory = await quotesRound(ctx, p.deck.day);
    if (memory) rounds.unshift(memory);
  }
  const dto = {
    id: row.id,
    gameId: row.gameId,
    name: getGame(row.gameId)!.name,
    kind: rules.kind,
    day: coupleDay(row.startedAt, ctx.couple.timezone),
    finished: !!row.finishedAt,
    rounds,
  };
  if (rules.kind === 'cards')
    return { ...dto, state: 'OPEN', mine: null, partnerSealed: false, partner: null };

  const mine = partOf(p, ctx.userId);
  const theirs = partOf(p, ctx.partnerId);
  const partnerSealed = !!theirs;
  // GOLDEN RULE: not a word of the other part before both are sealed.
  if (!mine || !theirs)
    return { ...dto, state: mine ? 'WAIT' : 'PLAY', mine, partnerSealed, partner: null };
  if (!hasSecondStep(rules.kind))
    return { ...dto, state: 'OPEN', mine, partnerSealed, partner: theirs };

  const chosen = pickOf(p, ctx.userId, 1)?.choice ?? null;
  const theirChoice = chosen === null ? null : (pickOf(p, ctx.partnerId, 1)?.choice ?? null);
  return {
    ...dto,
    state: chosen === null ? 'GUESS' : 'OPEN',
    mine,
    partnerSealed,
    partner: theirs,
    second: {
      mine: chosen,
      partner: theirChoice,
      ...(rules.kind === 'lie'
        ? {
            lies: {
              mine: pickOf(p, ctx.userId, 0)!.choice,
              partner: chosen === null ? null : pickOf(p, ctx.partnerId, 0)!.choice,
            },
          }
        : {}),
    },
  };
}

export async function getPartita(userId: string, id: string): Promise<PartitaDTO> {
  const ctx = await loadCoupleContext(userId);
  return toDTO(ctx, await loadPartita(ctx, id));
}

// ── Starting ───────────────────────────────────────────────────────────────

/** A past day both answered, the one read again the least. */
async function memoryDay(
  tx: Prisma.TransactionClient,
  ctx: CoupleContext,
  past: readonly Deck[],
  today: string,
): Promise<string | undefined> {
  const days = await tx.dayRecord.findMany({
    where: {
      coupleId: ctx.couple.id,
      day: { lt: today },
      answeredUserIds: { hasEvery: [ctx.userId, ctx.partnerId] },
    },
    orderBy: { day: 'asc' },
    select: { day: true },
  });
  const read = new Map<string, number>();
  for (const d of past) if (d.day) read.set(d.day, (read.get(d.day) ?? 0) + 1);
  return days.map((d) => d.day).sort((a, b) => (read.get(a) ?? 0) - (read.get(b) ?? 0))[0];
}

/**
 * « Iniziamo » : the game under way, or a new one. Both partners pressing it
 * together land in the same game. Cards stay the same all evening, on both
 * phones, unless the couple asks for others (`again`).
 */
export async function startPartita(
  userId: string,
  gameId: string,
  opts: { again?: boolean | undefined } = {},
  now = new Date(),
): Promise<PartitaDTO> {
  const ctx = await loadCoupleContext(userId);
  const game = getGame(gameId);
  if (!game) throw new GameError('NOT_FOUND');
  if (game.premium && !isPremium(ctx.couple, now)) throw new GameError('PREMIUM_REQUIRED');
  const coupleId = ctx.couple.id;
  const cards = RULES[game.id]!.kind === 'cards';
  const today = coupleDay(now, ctx.couple.timezone);

  const id = await prisma.$transaction(async (tx) => {
    await lock(tx, `partita:${coupleId}:${game.id}`);
    await markDay(tx, coupleId, today, userId, false);
    const sessions = await tx.gameSession.findMany({
      where: { coupleId, gameId: game.id, deck: { not: Prisma.DbNull } },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      select: { id: true, deck: true, startedAt: true, finishedAt: true },
    });
    const underWay = sessions.find((s) => {
      const deck = readDeck(s.deck);
      if (!deck || !itemsOf(game.id, deck)) return false;
      return cards
        ? !opts.again && coupleDay(s.startedAt, ctx.couple.timezone) === today
        : !s.finishedAt && now.getTime() - s.startedAt.getTime() < PARTITA_FRESH_MS;
    });
    if (underWay) return underWay.id;

    const past = sessions.flatMap((s) => readDeck(s.deck) ?? []);
    const items = drawItems(
      game.id,
      past.map((d) => d.items),
      `${coupleId}:${sessions.length}`,
    );
    const day = game.id === 'ricordi' ? await memoryDay(tx, ctx, past, today) : undefined;
    const deck: Deck = {
      // The past evening takes the place of a card: five in all.
      items: day ? items.slice(1) : items,
      ...(game.id === 'quanto' ? { first: userId } : {}),
      ...(day ? { day } : {}),
    };
    const made = await tx.gameSession.create({
      data: {
        coupleId,
        gameId: game.id,
        deck: deck as unknown as Prisma.InputJsonValue,
        startedAt: now,
        ...(cards ? { finishedAt: now } : {}),
      },
      select: { id: true },
    });
    if (cards) await markPlayedToday(tx, coupleId, today, game.id);
    return made.id;
  });
  return toDTO(ctx, await loadPartita(ctx, id));
}

/** « Giocato oggi » : once a day, for both. */
async function markPlayedToday(
  tx: Prisma.TransactionClient,
  coupleId: string,
  day: string,
  gameId: string,
): Promise<void> {
  await tx.gamePlay.createMany({ data: [{ coupleId, day, gameId }], skipDuplicates: true });
}

// ── Playing ────────────────────────────────────────────────────────────────

interface PickRow {
  round: number;
  choice: number;
  text?: string;
}

const isIndex = (n: unknown, length: number): n is number =>
  Number.isInteger(n) && (n as number) >= 0 && (n as number) < length;

/** Three short lines, each on one line, none empty. */
function threeLines(texts: string[] | undefined, max: number): string[] {
  const lines = (texts ?? []).map((t) => t.replace(/\s+/g, ' ').trim());
  if (lines.length !== 3 || lines.some((t) => !t || t.length > max))
    throw new GameError('INVALID_INPUT');
  return lines;
}

/** The rows of one person's part; refuses anything the game does not ask for. */
function rowsOf(kind: PartitaKind, items: readonly Item[], input: PartInput): PickRow[] {
  const L = PARTITA_LIMITS;
  const one = (value: unknown, choice = 0): PickRow[] => [
    { round: 0, choice, text: JSON.stringify(value) },
  ];
  switch (kind) {
    case 'choices': {
      const choices = input.choices ?? [];
      const ok =
        choices.length === items.length &&
        // Two options without a list of their own: Scegli tu.
        choices.every((c, r) => isIndex(c, items[r]!.opts?.length ?? 2));
      if (!ok) throw new GameError('INVALID_INPUT');
      return choices.map((choice, round) => ({ round, choice }));
    }
    case 'text': {
      const text = input.texts?.length === 1 ? input.texts[0]!.trim() : '';
      if (!text || text.length > L.text) throw new GameError('INVALID_INPUT');
      return one([text]);
    }
    case 'words':
      return one(threeLines(input.texts, L.word));
    case 'wishes':
      return one(threeLines(input.texts, L.wish));
    case 'lie': {
      const lines = threeLines(input.texts, L.sentence);
      if (!isIndex(input.lie, 3)) throw new GameError('INVALID_INPUT');
      return one(lines, input.lie);
    }
    case 'drawing': {
      const strokes = input.drawing ?? [];
      const ok =
        strokes.length > 0 &&
        strokes.length <= L.strokes &&
        strokes.reduce((n, s) => n + s.length, 0) <= L.numbers &&
        strokes.every(
          (s) => s.length >= 2 && s.length % 2 === 0 && s.every((n) => isIndex(n, L.side + 1)),
        );
      if (!ok) throw new GameError('INVALID_INPUT');
      return one(strokes);
    }
    case 'cards':
      throw new GameError('INVALID_INPUT');
  }
}

/**
 * Saves my rows for one step. Serialised per game: two last parts in the same
 * second end the game once, with one notification. Sent twice (a slow network,
 * a double tap), the first one stays and nothing else happens.
 */
async function seal(ctx: CoupleContext, p: Partita, rows: PickRow[], now: Date): Promise<void> {
  const { userId, partnerId, couple } = ctx;
  const { id, gameId } = p.row;
  const step = rows[0]!.round;
  const game = getGame(gameId)!;
  const day = coupleDay(now, couple.timezone);
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { firstName: true } });
  await prisma.$transaction(async (tx) => {
    await lock(tx, `partita:${id}`);
    const saved = await tx.gamePick.createMany({
      data: rows.map((r) => ({ sessionId: id, userId, ...r })),
      skipDuplicates: true,
    });
    if (!saved.count) return;
    await markDay(tx, couple.id, day, userId, false);
    const theirs = await tx.gamePick.count({
      where: { sessionId: id, userId: partnerId, round: step },
    });
    // The first of the two to finish the last step waits: nothing to tell yet,
    // the partner already knows it is their turn.
    const last = hasSecondStep(p.rules.kind) ? step === 1 : true;
    const over = last && theirs > 0;
    if (over) {
      await tx.gameSession.update({ where: { id }, data: { finishedAt: now } });
      await markPlayedToday(tx, couple.id, day, gameId);
    }
    if (step === 1 && !over) return;
    await enqueuePush(tx, {
      userId: partnerId,
      kind: over ? 'game_ready' : 'game_turn',
      dedupeKey: `partita:${id}:${step}:${over ? 'ready' : 'turn'}:${partnerId}`,
      nome: me?.firstName ?? null,
      // A Torrido is never named: it could be read on a locked screen.
      vars: { gioco: game.tags.includes('Torridi') ? '' : `${game.name}. ` },
      scheduledAt: now,
    });
  });
}

/** My whole part, sealed for good. */
export async function playPartita(
  userId: string,
  id: string,
  input: PartInput,
  now = new Date(),
): Promise<PartitaDTO> {
  const ctx = await loadCoupleContext(userId);
  const p = await loadPartita(ctx, id);
  if (!pickOf(p, userId, 0)) {
    await seal(ctx, p, rowsOf(p.rules.kind, p.items, input), now);
    return toDTO(ctx, await loadPartita(ctx, id));
  }
  return toDTO(ctx, p);
}

/** The second step, once both parts are open: the lie I found, the wish I chose. */
export async function choosePartita(
  userId: string,
  id: string,
  choice: number,
  now = new Date(),
): Promise<PartitaDTO> {
  const ctx = await loadCoupleContext(userId);
  const p = await loadPartita(ctx, id);
  if (!hasSecondStep(p.rules.kind) || !isIndex(choice, 3)) throw new GameError('INVALID_INPUT');
  if (!pickOf(p, userId, 0) || !pickOf(p, ctx.partnerId, 0)) throw new GameError('OUT_OF_ORDER');
  if (!pickOf(p, userId, 1)) {
    await seal(ctx, p, [{ round: 1, choice }], now);
    return toDTO(ctx, await loadPartita(ctx, id));
  }
  return toDTO(ctx, p);
}

/** I have looked at the result: the game leaves the top of my Giochi. */
export async function seePartita(userId: string, id: string): Promise<void> {
  const ctx = await loadCoupleContext(userId);
  await prisma.$executeRaw`
    UPDATE "GameSession" SET "seenBy" = array_append("seenBy", ${userId})
    WHERE "id" = ${id} AND "coupleId" = ${ctx.couple.id}
      AND "finishedAt" IS NOT NULL AND NOT (${userId} = ANY("seenBy"))`;
}

// ── Giochi: the games under way ────────────────────────────────────────────

/** Up to me first, then up to my partner; the most recent first. */
const ORDER: Record<PartitaState, number> = { OPEN: 0, GUESS: 0, PLAY: 0, WAIT: 1 };

export async function partiteFor(
  ctx: CoupleContext,
  now: Date,
): Promise<Pick<GiochiDTO, 'partite' | 'ultime'>> {
  const since = new Date(now.getTime() - PARTITA_FRESH_MS);
  const forTwo = Object.keys(RULES).filter((g) => RULES[g]!.kind !== 'cards');
  const base = { coupleId: ctx.couple.id, gameId: { in: forTwo }, deck: { not: Prisma.DbNull } };
  const [recent, over] = await Promise.all([
    prisma.gameSession.findMany({
      where: {
        ...base,
        OR: [{ finishedAt: null, startedAt: { gte: since } }, { finishedAt: { gte: since } }],
      },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        gameId: true,
        deck: true,
        finishedAt: true,
        seenBy: true,
        picks: { where: { round: { lte: 1 } }, select: { userId: true, round: true } },
      },
    }),
    prisma.gameSession.findMany({
      where: { ...base, finishedAt: { not: null } },
      orderBy: [{ finishedAt: 'desc' }, { id: 'desc' }],
      distinct: ['gameId'],
      select: { id: true, gameId: true, deck: true, startedAt: true },
    }),
  ]);
  const readable = (s: { gameId: string; deck: Prisma.JsonValue }): boolean => {
    const deck = readDeck(s.deck);
    return !!deck && !!itemsOf(s.gameId, deck);
  };

  const partite: GiochiDTO['partite'] = [];
  for (const s of recent) {
    if (!readable(s)) continue;
    const done = (userId: string, round: number) =>
      s.picks.some((x) => x.userId === userId && x.round === round);
    let state: PartitaState;
    if (s.finishedAt) {
      if (s.seenBy.includes(ctx.userId)) continue;
      state = 'OPEN';
    } else if (!done(ctx.userId, 0)) state = 'PLAY';
    else if (!done(ctx.partnerId, 0)) state = 'WAIT';
    // Both parts are open and the game is not over: a second step is missing.
    else state = done(ctx.userId, 1) ? 'WAIT' : 'GUESS';
    partite.push({
      id: s.id,
      gameId: s.gameId,
      state,
      partnerSealed: done(ctx.partnerId, 0),
    });
  }
  partite.sort((a, b) => ORDER[a.state] - ORDER[b.state]);
  return {
    partite,
    ultime: Object.fromEntries(
      over
        .filter(readable)
        .map((s) => [s.gameId, { id: s.id, day: coupleDay(s.startedAt, ctx.couple.timezone) }]),
    ),
  };
}

// ── « Scarica i vostri ricordi » ───────────────────────────────────────────

/** A drawing as a small picture any browser opens. */
function drawingSvg(strokes: readonly number[][]): string {
  const d = strokes
    .map((s) => {
      const points: string[] = [];
      for (let i = 0; i < s.length; i += 2) points.push(`${s[i]} ${s[i + 1]}`);
      // A single point is a dot: a line to itself, drawn round.
      return `M${points[0]}L${(points.length > 1 ? points.slice(1) : points).join('L')}`;
    })
    .join('');
  const side = PARTITA_LIMITS.side;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}"><path d="${d}" fill="none" stroke="#6E2434" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/**
 * My games: what I sealed, and my partner's part only where both were open.
 * Works for someone who left the space too: no couple context needed.
 */
export async function exportPartite(
  couple: { id: string; timezone: string },
  userId: string,
  partner: { id: string; firstName: string | null } | null,
): Promise<NonNullable<NoidueExport['games']>> {
  const rows = await prisma.gameSession.findMany({
    where: {
      coupleId: couple.id,
      deck: { not: Prisma.DbNull },
      picks: { some: { userId, round: 0 } },
    },
    orderBy: [{ startedAt: 'asc' }, { id: 'asc' }],
    select: sessionSelect,
  });
  const out: NonNullable<NoidueExport['games']> = [];
  for (const row of rows) {
    const p = readPartita(row);
    const mine = p && partOf(p, userId);
    if (!p || !mine) continue;
    const theirs = partner ? partOf(p, partner.id) : null;
    const { kind } = p.rules;
    const myChoice = pickOf(p, userId, 1)?.choice ?? null;
    const theirChoice = myChoice === null || !partner ? null : pickOf(p, partner.id, 1)?.choice;
    /** Three lines on one; the lie, or the wish the other one chose, is marked. */
    const line = (part: PartitaPartDTO, marked: number | null | undefined): string => {
      if (part.drawing) return drawingSvg(part.drawing);
      const label = kind === 'lie' ? 'bugia' : 'scelto';
      return part.texts!.map((t, i) => (i === marked ? `${t} (${label})` : t)).join(' · ');
    };
    const lieOf = (id: string) => pickOf(p, id, 0)!.choice;
    const rounds = roundsOf(p, userId, partner?.firstName ?? null);
    out.push({
      name: getGame(row.gameId)!.name,
      day: coupleDay(row.startedAt, couple.timezone),
      rounds: rounds.map((r, i) => {
        if (kind === 'choices') {
          const opts = r.opts!;
          return {
            text: row.gameId === 'scegli' ? opts.join(' / ') : r.text,
            mine: opts[mine.choices![i]!]!,
            ...(theirs ? { partner: opts[theirs.choices![i]!]! } : {}),
          };
        }
        const mineMark = kind === 'lie' ? lieOf(userId) : kind === 'wishes' ? theirChoice : null;
        const theirMark =
          kind === 'lie' ? (myChoice === null ? null : lieOf(partner!.id)) : myChoice;
        return {
          text: r.text,
          mine: line(mine, mineMark),
          ...(theirs ? { partner: line(theirs, theirMark) } : {}),
        };
      }),
    });
  }
  return out;
}
