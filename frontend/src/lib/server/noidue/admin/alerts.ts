// Les alertes : une même panne = une ligne et un compte, pas cent lignes. Le
// porteur est prévenu à la première, pas à chacune. Rien ici ne permet de
// retrouver un couple : on garde des empreintes à clé, effacées au traitement.
import 'server-only';
import { createHmac, randomUUID } from 'node:crypto';
import { Prisma, type AdminAlert } from '@prisma/client';
import {
  KINDS,
  MAX_SEEN,
  type AlertDetail,
  type AlertKind,
  type AlertView,
  type Severity,
} from '@/lib/admin/alerts';
import { log } from '@/lib/server/observability/log';
import { prisma } from '@/lib/server/prisma';
import { databaseDown } from '../db-errors';
import { mailWhenDown, notifyAdmins } from './notify';

const MAX_DEVICES = 5;
/** Beyond this many open alerts, new ones are gathered by kind. */
const MAX_OPEN = 100;
const DONE_SHOWN = 50;

export interface NoteOptions {
  now?: Date;
  /** Whoever met the breakdown: only their couple is counted, never kept. */
  userId?: string | undefined;
  coupleIds?: string[];
  /** « Android 15 · v1.0.0 ». */
  device?: string | undefined;
  /** How many at once. */
  times?: number;
  /** When it really began, if that was before now. */
  since?: Date;
  /** One event that lasts: noticing it again does not count it twice. */
  once?: boolean;
}

/** `minutes` changes from one time to the next: it does not make another alert. */
const keyOf = (kind: AlertKind, detail: AlertDetail): string =>
  [
    kind,
    ...Object.entries(detail).flatMap(([k, v]) => (k === 'minutes' ? [] : [`${k}=${v}`])),
  ].join('|');

async function fingerprints(key: string, o: NoteOptions): Promise<string[]> {
  const secret = process.env.NOIDUE_DATA_KEY;
  if (!secret) return [];
  let ids = o.coupleIds ?? [];
  if (o.userId) {
    const mine = await prisma.coupleMember.findUnique({
      where: { userId: o.userId },
      select: { coupleId: true },
    });
    if (mine) ids = [...ids, mine.coupleId];
  }
  return [...new Set(ids)]
    .slice(0, MAX_SEEN)
    .map((id) =>
      createHmac('sha256', secret).update(`${key}|${id}`).digest('base64url').slice(0, 12),
    );
}

/** Never throws, and never makes the person wait: see `later()` and watch.ts. */
export async function noteAlert(
  kind: AlertKind,
  detail: AlertDetail,
  o: NoteOptions = {},
): Promise<void> {
  const now = o.now ?? new Date();
  const { severity, service } = KINDS[kind];
  const key = keyOf(kind, detail);
  const times = o.times ?? 1;
  try {
    const seen = await fingerprints(key, o);
    const devices = o.device ? [o.device] : [];
    const together = Prisma.sql`CASE WHEN cardinality(a."seen") >= ${MAX_SEEN} THEN a."seen"
      ELSE ARRAY(SELECT DISTINCT unnest(a."seen" || EXCLUDED."seen")) END`;
    const [row] = await prisma.$queryRaw<{ fresh: boolean }[]>`
      WITH target AS (
        SELECT (SELECT count(*) FROM "AdminAlert" WHERE "doneAt" IS NULL) < ${MAX_OPEN}
          OR EXISTS (SELECT 1 FROM "AdminAlert" WHERE "openKey" = ${key}) AS "own"
      )
      INSERT INTO "AdminAlert" AS a ("id", "openKey", "kind", "severity", "service", "detail",
        "count", "couples", "seen", "devices", "firstAt", "lastAt")
      SELECT ${randomUUID()},
        CASE WHEN target."own" THEN ${key} ELSE ${`${kind}|*`} END,
        ${kind}, ${severity}, ${service},
        CASE WHEN target."own" THEN ${JSON.stringify(detail)}::jsonb ELSE '{}'::jsonb END,
        ${times}::int, ${seen.length}::int, ${seen}::text[], ${devices}::text[],
        ${o.since ?? now}, ${now}
      FROM target
      ON CONFLICT ("openKey") DO UPDATE SET
        "count" = a."count" + ${o.once ? 0 : times}::int,
        "seen" = ${together},
        "couples" = cardinality(${together}),
        "devices" = (ARRAY(SELECT DISTINCT unnest(a."devices" || EXCLUDED."devices")))[1:${MAX_DEVICES}::int],
        "detail" = CASE
          WHEN (EXCLUDED."detail"->>'minutes')::int > (a."detail"->>'minutes')::int
          THEN EXCLUDED."detail" ELSE a."detail" END,
        "firstAt" = LEAST(a."firstAt", EXCLUDED."firstAt"),
        "lastAt" = GREATEST(a."lastAt", EXCLUDED."lastAt")
      RETURNING (xmax = 0) AS "fresh"`;
    if (row?.fresh) await notifyAdmins(now);
  } catch (err) {
    log.error('admin: alert not recorded', {
      kind,
      error: err instanceof Error ? err.name : 'unknown',
    });
    if (databaseDown(err)) await mailWhenDown(now);
  }
}

const RANK: Record<Severity, number> = { CRIT: 0, WARN: 1, INFO: 2 };

const viewOf = (a: AdminAlert): AlertView => ({
  id: a.id,
  kind: a.kind as AlertKind,
  severity: a.severity as Severity,
  service: a.service as AlertView['service'],
  detail: a.detail as AlertDetail,
  count: a.count,
  couples: a.couples,
  devices: a.devices,
  firstAt: a.firstAt,
  lastAt: a.lastAt,
  doneAt: a.doneAt,
  note: a.note,
});

export async function listAlerts(): Promise<{ open: AlertView[]; done: AlertView[] }> {
  const [open, done] = await Promise.all([
    prisma.adminAlert.findMany({ where: { doneAt: null }, orderBy: { lastAt: 'desc' } }),
    prisma.adminAlert.findMany({
      where: { doneAt: { not: null } },
      orderBy: { doneAt: 'desc' },
      take: DONE_SHOWN,
    }),
  ]);
  return {
    open: open.map(viewOf).sort((a, b) => RANK[a.severity] - RANK[b.severity]),
    done: done.map(viewOf),
  };
}

/** The number beside « Supervision », in the menu. */
export const openAlertCount = (): Promise<number> =>
  prisma.adminAlert.count({ where: { doneAt: null } });

/** Doing it twice changes nothing: the first note and the first time stay. */
export async function resolveAlert(
  id: string,
  note: string | undefined,
  now = new Date(),
): Promise<'done' | 'already' | 'unknown'> {
  const { count } = await prisma.adminAlert.updateMany({
    where: { id, doneAt: null },
    data: { doneAt: now, openKey: null, seen: [], ...(note ? { note } : {}) },
  });
  if (count > 0) return 'done';
  return (await prisma.adminAlert.count({ where: { id } })) > 0 ? 'already' : 'unknown';
}
