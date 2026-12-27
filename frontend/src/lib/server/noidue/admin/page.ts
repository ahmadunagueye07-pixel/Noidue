// Ce que les pages de l'administration lisent avant de s'écrire : la session,
// la langue, la vue. Chaque page appelle `requireAdmin` elle-même : ni le
// proxy ni la mise en page ne suffisent.
import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Lang } from '@/lib/admin/alert-texts';
import { LEVELS, type NotifyLevel } from '@/lib/admin/alerts';
import { ADMIN_COOKIE, LANG_COOKIE, VIEW_COOKIE } from '@/lib/admin/cookies';
import { signInPath } from '@/lib/admin/next-page';
import { prisma } from '@/lib/server/prisma';
import { stageOf, type StageInfo } from './entry';
import { readSession, type AdminSessionView } from './session';

const cookie = async (name: string) => (await cookies()).get(name)?.value;

export const sessionToken = async (): Promise<string> => (await cookie(ADMIN_COOKIE)) ?? '';

/** Read once per page, however many parts of it ask. */
export const currentSession = cache(async () => readSession(await sessionToken()));

/** `here`: the page to come back to after signing in. */
export async function requireAdmin(here: string): Promise<AdminSessionView> {
  const session = await currentSession();
  if (!session) redirect(signInPath(here, 'ferme'));
  if (session.step !== 'in') redirect('/admin/verification');
  return session;
}

export async function pageLang(): Promise<Lang> {
  return (await cookie(LANG_COOKIE)) === 'it' ? 'it' : 'fr';
}

export async function pageStage(): Promise<StageInfo> {
  return stageOf(process.env, await cookie(VIEW_COOKIE));
}

/** The couples behind the numbers, as last counted; null before the first count. */
export async function knownCouples(): Promise<number | null> {
  const row = await prisma.dailyCounter.findFirst({
    where: { name: 'couples' },
    orderBy: { day: 'desc' },
    select: { value: true },
  });
  return row?.value ?? null;
}

/** How this person wants to be told of the alerts. */
export async function notifyChoices(
  userId: string,
): Promise<{ mail: boolean; level: NotifyLevel; devices: number }> {
  const [profile, devices] = await Promise.all([
    prisma.adminProfile.findUnique({ where: { userId } }),
    prisma.adminDevice.count({ where: { userId } }),
  ]);
  const level = profile?.notifyLevel ?? '';
  return {
    mail: profile?.notifyMail ?? false,
    level: level in LEVELS ? (level as NotifyLevel) : 'WARN',
    devices,
  };
}
