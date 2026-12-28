// Ce que l'app dit d'elle-même : combien d'ouvertures, combien d'arrêts
// brusques. Aucun compte, aucun modèle de téléphone, aucun texte.
import 'server-only';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { later } from '../later';
import { noteAlert } from './alerts';
import { adminDay, type EventCounter } from './counters';

export interface Crash {
  app?: string | undefined;
  os?: string | undefined;
  error?: string | undefined;
}

export interface AppReport {
  /** Drawn by the phone: the same report sent twice counts once. */
  id: string;
  platform: 'android' | 'ios';
  sessions: number;
  crashes: Crash[];
}

const SYSTEM = { android: 'Android', ios: 'iOS' };

async function noteCrashes({ platform, crashes }: AppReport, now: Date): Promise<void> {
  const same = new Map<string, { crash: Crash; times: number }>();
  for (const crash of crashes) {
    const key = JSON.stringify([crash.app, crash.os, crash.error]);
    const known = same.get(key);
    if (known) known.times++;
    else same.set(key, { crash, times: 1 });
  }
  for (const { crash, times } of same.values()) {
    const { app, os, error } = crash;
    const device = [os && `${SYSTEM[platform]} ${os}`, app && `v${app}`]
      .filter(Boolean)
      .join(' · ');
    await noteAlert(
      'crash',
      { platform, ...(app && { app }), ...(error && { error }) },
      { now, times, ...(device && { device }) },
    );
  }
}

/** Counts a report, once, and tells the owner about the crashes afterwards. */
export async function recordHealth(report: AppReport, now = new Date()): Promise<void> {
  const numbers: [EventCounter, number][] = [
    [`session.${report.platform}`, report.sessions],
    [`crash.${report.platform}`, report.crashes.length],
  ];
  const rows = numbers
    .filter(([, n]) => n > 0)
    .map(([name, n]) => Prisma.sql`(${name}, ${n}::int)`);
  // The mark and the numbers together: all of it, or nothing.
  const counted = await prisma.$executeRaw`
    WITH mark AS (
      INSERT INTO "AppReport" ("id", "at") VALUES (${report.id}, ${now})
      ON CONFLICT DO NOTHING RETURNING "id"
    )
    INSERT INTO "DailyCounter" ("day", "name", "value")
    SELECT ${adminDay(now)}, v."name", v."n"
    FROM mark, (VALUES ${Prisma.join(rows)}) AS v("name", "n")
    ON CONFLICT ("day", "name") DO UPDATE
      SET "value" = "DailyCounter"."value" + EXCLUDED."value"`;
  if (counted > 0 && report.crashes.length > 0)
    later('admin: crashes', () => noteCrashes(report, now));
}
