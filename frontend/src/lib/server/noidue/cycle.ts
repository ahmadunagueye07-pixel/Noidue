// Ciclo (cahier §10) : les dates restent sur le téléphone. Seulement pendant
// le partage — choisi explicitement — le serveur garde le dernier début et
// la durée, pour montrer au partenaire le prochain début, et rien d'autre.
import 'server-only';
import { prisma } from '@/lib/server/prisma';
import { CoupleError } from './couple';
import { CYCLE_MAX, CYCLE_MIN } from './cycle-math';
import { coupleDay, daysBetween, isCalendarDate } from './day';

/** An older start says little about the next one. */
const LAST_START_MAX_AGE_DAYS = 366;

export async function shareCycle(
  userId: string,
  input: { lastStart: string; length: number },
  now = new Date(),
): Promise<void> {
  const member = await prisma.coupleMember.findUnique({
    where: { userId },
    select: { couple: { select: { timezone: true } } },
  });
  if (!member) throw new CoupleError('NO_COUPLE');
  const today = coupleDay(now, member.couple.timezone);
  const { lastStart, length } = input;
  if (
    !isCalendarDate(lastStart) ||
    lastStart > today ||
    daysBetween(lastStart, today) > LAST_START_MAX_AGE_DAYS ||
    !Number.isInteger(length) ||
    length < CYCLE_MIN ||
    length > CYCLE_MAX
  )
    throw new CoupleError('INVALID_INPUT');
  await prisma.user.update({
    where: { id: userId },
    data: { cycleLastStart: lastStart, cycleLength: length },
  });
}

/** « Il tuo ciclo è di nuovo solo tuo »: nothing stays on the server. */
export async function unshareCycle(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { cycleLastStart: null, cycleLength: null },
  });
}
