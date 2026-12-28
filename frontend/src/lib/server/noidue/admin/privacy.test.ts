// La promesse de l'administration : des nombres, jamais ce qu'un couple écrit.
// La base est remplie par un couple qui a écrit partout ; les trois pages sont
// construites comme le navigateur les reçoit, et rien de ce couple n'y est.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isValidElement } from 'react';
import { Prisma } from '@prisma/client';
import { NextRequest } from 'next/server';
import { OWNER, signedInOwner } from '@/test-utils/noidue-console';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock('@/lib/server/prisma', async () => ({
  prisma: (await import('@/test-utils/noidue-db')).testDb,
}));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
  }),
}));

import DashboardPage from '@/app/admin/(espace)/page';
import SubscriptionsPage from '@/app/admin/(espace)/abonnements/page';
import SupervisionPage from '@/app/admin/(espace)/supervision/page';
import { coupleDay } from '../day';
import { noteAlert } from './alerts';
import { recordHealth } from './app-health';
import { createCodes, redeemCode } from './premium-codes';
import { watched } from './watch';

/** The tables of the starter that Noidue does not use. */
const STARTER = [
  ...['AdminAction', 'Organization', 'OrganizationMember', 'VerificationCode', 'FileUpload'],
  ...['EmailJob', 'Notification', 'NotificationPreferences', 'OutboxEvent', 'WebhookLog'],
  ...['Order', 'Withdrawal'],
];
/** What the administration keeps for itself, and shows. */
const OWN = [
  ...['AdminProfile', 'AdminSession', 'AdminDevice', 'AdminAlert', 'DailyCounter', 'Heartbeat'],
  ...['AppReport', 'Coupon', 'PremiumCode'],
];
/** All the others hold something of a person or of a couple: a new one too. */
const PRIVATE = Prisma.dmmf.datamodel.models
  .map((m) => m.name)
  .filter((name) => !STARTER.includes(name) && !OWN.includes(name));

/** Every word and number inside a value, shown or not. */
function inside(value: unknown, seen = new Set<object>()): string[] {
  if (typeof value === 'string' || typeof value === 'number') return [String(value)];
  if (typeof value !== 'object' || value === null || seen.has(value)) return [];
  seen.add(value);
  if (value instanceof Date) return [value.toISOString()];
  if (isValidElement(value)) return inside(value.props, seen);
  const parts = Symbol.iterator in value ? [...(value as Iterable<unknown>)] : Object.values(value);
  return parts.flatMap((part) => inside(part, seen));
}

const COMMON = /^(.{1,3}|\d{4}-\d\d-\d\d(T.*)?|\d\d-\d\d|\d\d:\d\d|\d+)$/;

/** What the couple has written, and what designates it, straight from the tables. */
async function privateWords(): Promise<string[]> {
  const words = new Set<string>();
  for (const name of PRIVATE) {
    const table = (testDb as unknown as Record<string, { findMany(): Promise<object[]> }>)[
      name[0]!.toLowerCase() + name.slice(1)
    ]!;
    const rows = await table.findMany();
    expect(rows.length, `nothing of ${name} in this test`).toBeGreaterThan(0);
    for (const word of inside(rows)) if (!COMMON.test(word)) words.add(word);
  }
  return [...words];
}

async function aCoupleThatWroteEverywhere(): Promise<{ id: string; userId: string }> {
  const now = new Date();
  const day = coupleDay(now, 'Europe/Rome');
  const giulia = await makeUser('Giuliana');
  const marco = await makeUser('Marcantonio');
  await testDb.user.update({
    where: { id: giulia },
    data: {
      name: 'Giuliana Bellini',
      avatarUrl: 'https://example.com/giuliana.jpg',
      pushToken: 'ExponentPushToken[giuliana]',
      photoId: 'photo-of-giuliana',
      appleRefreshToken: 'sealed:apple-token',
      birthday: '07-21',
      cycleLastStart: day,
      cycleLength: 28,
      oauthAccounts: { create: { provider: 'google', providerAccountId: 'google-sub-giuliana' } },
      clientWrites: { create: { clientId: 'write-1', refId: 'row-1' } },
    },
  });
  const { id } = await testDb.couple.create({
    data: {
      inviteCode: 'CUORE7',
      inviteExpiresAt: now,
      startedAt: day,
      since: '2021-05-09',
      city: 'Castelfranco',
      members: { create: [{ userId: giulia }, { userId: marco }] },
      projects: {
        create: {
          type: 'MATRIMONIO',
          title: 'Sposarsi a settembre',
          targetLabel: 'fine estate',
          firstStep: 'Parlare con don Paolo',
          goalCents: 1_234_500,
          steps: { create: { position: 1, title: 'Scegliere la chiesa', dueLabel: 'marzo' } },
        },
      },
      questions: { create: { day, questionId: 'q-question-of-tonight' } },
      answers: {
        create: { day, userId: giulia, text: 'Ho paura di perderti', clientId: 'answer-1' },
      },
      halves: {
        create: {
          week: day,
          userId: marco,
          promptId: 'phrase-of-the-week',
          first: true,
          text: 'Quando torno a casa stanco',
          clientId: 'half-1',
        },
      },
      moods: { create: { userId: giulia, day, value: 'TEMPESTOSO', clientId: 'mood-1' } },
      days: { create: { day, presentUserIds: [giulia, marco], answeredUserIds: [giulia] } },
      journeys: {
        create: { theme: 'theme-of-the-week', startDay: day, doneDays: [0], phrase: 'Noi due' },
      },
      reactions: { create: { day, userId: marco, kind: 'reaction-embrace' } },
      gamePlays: { create: { day, gameId: 'game-played' } },
      sfidaMarks: { create: { day, week: day } },
      gameSessions: {
        create: {
          gameId: 'game-of-two',
          deck: { items: ['card-of-the-game'] },
          picks: {
            create: { userId: giulia, round: 0, choice: 1, text: 'Il tuo sorriso storto' },
          },
        },
      },
      memories: {
        create: {
          id: 'memory-1',
          authorId: marco,
          kind: 'PHOTO',
          day,
          title: 'La gita al lago',
          place: 'Sirmione',
          caption: 'Pioveva tanto',
          mediaKey: 'couples/memory-1.jpg',
          thumbKey: 'couples/memory-1-small.jpg',
          mime: 'image/jpeg',
          bytes: 1_000,
        },
      },
      gardenNotes: { create: { userId: giulia, text: 'sealed:secret-note' } },
      dates: { create: { title: 'Il primo bacio', monthDay: '02-14', year: 2021 } },
    },
  });
  await testDb.mediaUpload.create({
    data: {
      coupleId: id,
      userId: marco,
      purpose: 'memory',
      kind: 'PHOTO',
      mime: 'image/jpeg',
      bytes: 1_000,
      thumbBytes: 100,
      expiresAt: now,
    },
  });
  await testDb.storagePurge.create({ data: { prefix: `couples/${id}/old/` } });
  await testDb.pushJob.create({
    data: {
      userId: marco,
      kind: 'answered',
      title: 'Giuliana ha risposto',
      body: 'La sua risposta è sigillata.',
      data: { screen: 'screen-to-open' },
      dedupeKey: `answered:${id}:${day}`,
      status: 'DEAD',
      lastError: 'DeviceNotRegistered',
    },
  });
  return { id, userId: giulia };
}

/** Everything that can go wrong for them, with their own words in the error. */
async function breakdowns({ id, userId }: { id: string; userId: string }): Promise<void> {
  const boom = Object.assign(new Error('Unique failed: «Ho paura di perderti»'), {
    code: 'Ho paura di perderti',
    meta: { target: 'Giuliana' },
  });
  await watched(
    new NextRequest(`https://noidue.example/api/couple/projects/${id}?of=Giuliana`, {
      method: 'PATCH',
      headers: { 'x-noidue-app': 'android 15; 1.0.0', 'x-user': 'Giuliana' },
    }),
    async (trace) => {
      trace.userId = userId;
      throw boom;
    },
  ).catch(() => undefined);
  await vi.waitFor(async () => expect(await testDb.adminAlert.count()).toBe(1));
  await noteAlert('push', { minutes: 7 }, { coupleIds: [id] });
  await recordHealth({
    id: '6b0c2d9e-7f8a-4c1d-9e2f-3a4b5c6d7e8f',
    platform: 'android',
    sessions: 4,
    crashes: [{ app: '1.0.0', os: '15', error: 'domanda.TypeError' }],
  });
}

const PAGES: [string, () => Promise<unknown>][] = [
  ['the dashboard', () => DashboardPage()],
  ['the subscriptions', () => SubscriptionsPage()],
  ['the supervision', () => SupervisionPage({ searchParams: Promise.resolve({}) })],
];

beforeEach(() => {
  jar.clear();
  vi.stubEnv('NOIDUE_ADMIN_EMAILS', OWNER);
  vi.stubEnv('NOIDUE_DATA_KEY', Buffer.alloc(32, 7).toString('base64'));
});

describe('what counts as private', () => {
  it('every table is on one side or the other', () => {
    expect(PRIVATE).toContain('Answer');
    expect(PRIVATE).toContain('GardenNote');
    const all = Prisma.dmmf.datamodel.models.map((m) => m.name);
    expect(all).toEqual(expect.arrayContaining([...STARTER, ...OWN]));
  });
});

describeDb('no page of the administration shows anything of a couple', () => {
  it('neither a word, nor a name, nor an identifier: in any view, in any language', async () => {
    const couple = await aCoupleThatWroteEverywhere();
    await breakdowns(couple);
    const [code] = await createCodes(1, 3);
    await redeemCode(couple.userId, code!);
    const words = await privateWords();
    for (const word of ['Ho paura di perderti', 'Giuliana', 'CUORE7', 'Sirmione', couple.id])
      expect(words).toContain(word);

    jar.set('noidue-admin', (await signedInOwner()).token);
    for (const view of ['beta', 'production'])
      for (const lang of ['fr', 'it']) {
        jar.set('noidue-admin-view', view);
        jar.set('noidue-admin-lang', lang);
        for (const [name, page] of PAGES) {
          const sent = inside(await page()).join('\n');
          expect(sent.length, name).toBeGreaterThan(1_000);
          expect(
            words.filter((word) => sent.includes(word)),
            `${name}, ${view}, ${lang}`,
          ).toEqual([]);
        }
      }
  });
});
