// Prévenir le porteur : sur son téléphone (notification du navigateur) et par
// e-mail, une seule fois par alerte et selon le niveau choisi dans « Être
// prévenu ». Si rien n'a pu partir, la tâche de chaque minute réessaie.
import 'server-only';
import type { AdminAlert, AdminDevice } from '@prisma/client';
import {
  LEVELS,
  type AlertDetail,
  type AlertKind,
  type NotifyLevel,
  type Service,
  type Severity,
} from '@/lib/admin/alerts';
import {
  alertTitle,
  alertWhere,
  serviceName,
  severityName,
  type Lang,
} from '@/lib/admin/alert-texts';
import { createMailer } from '@/lib/server/email';
import { log } from '@/lib/server/observability/log';
import { prisma } from '@/lib/server/prisma';
import { redis } from '@/lib/server/redis';
import { adminEmails, isAdminEmail } from './entry';
import { sendWebPush, type PushMessage } from './web-push';

const MINUTE = 60_000;
/** Nothing got through: tried again until the breakdown is this old. */
const TRY_MS = 60 * MINUTE;
const DOWN_EVERY_MS = 30 * MINUTE;
/** Beyond this many at once, one message for all. */
const ONE_BY_ONE = 3;
const PAGE = '/admin/supervision';

/** Is the mail service configured on this server? */
export function mailReady(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

interface Letter {
  title: string;
  lines: string[];
  /** A page of the administration. */
  path: string;
}

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

async function mail(to: string, letter: Letter, lang: Lang): Promise<boolean> {
  if (!mailReady()) return false;
  const link = `${(process.env.APP_URL ?? '').replace(/\/$/, '')}${letter.path}`;
  const open = lang === 'fr' ? "Ouvrir l'administration" : "Apri l'amministrazione";
  try {
    await createMailer({
      RESEND_API_KEY: process.env.RESEND_API_KEY!,
      EMAIL_FROM: process.env.EMAIL_FROM!,
    }).send({
      to,
      subject: `Noidue · ${letter.title}`,
      text: [letter.title, ...letter.lines, '', `${open} : ${link}`].join('\n'),
      html: `<div style="font-family:sans-serif;color:#2B211E;line-height:1.5">
<h1 style="font-size:20px;color:#6E2434">${escape(letter.title)}</h1>
${letter.lines.map((l) => `<p>${escape(l)}</p>`).join('\n')}
<p><a href="${escape(link)}" style="color:#6E2434">${open}</a></p>
</div>`,
    });
    return true;
  } catch (err) {
    // The error of the mail service can quote the address: only its class.
    log.warn('admin: mail not sent', { error: err instanceof Error ? err.name : 'unknown' });
    return false;
  }
}

/** Sends to every phone, and forgets the ones that no longer want it. */
async function toPhones(devices: AdminDevice[], message: PushMessage): Promise<number> {
  const results = await Promise.all(devices.map((d) => sendWebPush(d, message)));
  const gone = devices.filter((_d, i) => results[i] === 'gone').map((d) => d.id);
  if (gone.length > 0) await prisma.adminDevice.deleteMany({ where: { id: { in: gone } } });
  return results.filter((r) => r === 'sent').length;
}

const langOf = (value: string): Lang => (value === 'it' ? 'it' : 'fr');
const severityOf = (a: AdminAlert) => a.severity as Severity;

function lineOf(a: AdminAlert, lang: Lang): string {
  const words = { kind: a.kind as AlertKind, detail: a.detail as AlertDetail };
  return [
    severityName(severityOf(a), lang),
    serviceName(a.service as Service, lang),
    alertWhere(words, lang),
  ]
    .filter(Boolean)
    .join(' · ');
}
const titleOf = (a: AdminAlert, lang: Lang) =>
  alertTitle({ kind: a.kind as AlertKind, detail: a.detail as AlertDetail }, lang);

function lettersFor(alerts: AdminAlert[], lang: Lang): (Letter & { tag: string })[] {
  if (alerts.length <= ONE_BY_ONE)
    return alerts.map((a) => ({
      title: titleOf(a, lang),
      lines: [lineOf(a, lang)],
      path: `${PAGE}?alerte=${a.id}`,
      tag: `alert-${a.id}`,
    }));
  return [
    {
      title: lang === 'fr' ? `${alerts.length} nouvelles alertes` : `${alerts.length} nuovi avvisi`,
      lines: alerts.slice(0, 5).map((a) => titleOf(a, lang)),
      path: PAGE,
      tag: 'alerts',
    },
  ];
}

/** Tells every owner about the alerts nobody was told about yet. */
export async function notifyAdmins(now = new Date()): Promise<void> {
  // Whoever takes an alert here is the only one to tell it.
  const fresh = await prisma.$queryRaw<AdminAlert[]>`
    UPDATE "AdminAlert" SET "notifiedAt" = ${now}
    WHERE "doneAt" IS NULL AND "notifiedAt" IS NULL
    RETURNING *`;
  if (fresh.length === 0) return;
  const owners = await prisma.adminProfile.findMany({
    where: { totpSecret: { not: null }, user: { status: 'ACTIVE' } },
    include: { user: { select: { email: true, adminDevices: true } } },
  });

  let tried = 0;
  let sent = 0;
  await Promise.all(
    owners.map(async (o) => {
      if (!isAdminEmail(o.user.email)) return;
      const wanted = LEVELS[o.notifyLevel as NotifyLevel] ?? LEVELS.WARN;
      const alerts = fresh.filter((a) => wanted.includes(severityOf(a)));
      const lang = langOf(o.lang);
      const byMail = o.notifyMail && mailReady();
      for (const letter of lettersFor(alerts, lang)) {
        const message = {
          title: letter.title,
          body: letter.lines.join('\n'),
          url: letter.path,
          tag: letter.tag,
        };
        tried += o.user.adminDevices.length + (byMail ? 1 : 0);
        const [phones, mailed] = await Promise.all([
          toPhones(o.user.adminDevices, message),
          byMail ? mail(o.user.email, letter, lang) : false,
        ]);
        sent += phones + (mailed ? 1 : 0);
      }
    }),
  );
  if (tried === 0 || sent > 0) return;
  // Nobody could be told: the next minute tries again, while it is recent.
  await prisma.adminAlert.updateMany({
    where: {
      id: { in: fresh.map((a) => a.id) },
      lastAt: { gt: new Date(now.getTime() - TRY_MS) },
    },
    data: { notifiedAt: null },
  });
}

/** « Envoyer une alerte de test » : on every channel of this owner. */
export async function sendTest(
  userId: string,
  lang: Lang,
): Promise<{ phones: number; mail: boolean; tried: number }> {
  const owner = await prisma.adminProfile.findUnique({
    where: { userId },
    include: { user: { select: { email: true, adminDevices: true } } },
  });
  if (!owner) return { phones: 0, mail: false, tried: 0 };
  const letter: Letter =
    lang === 'fr'
      ? {
          title: 'Alerte de test',
          lines: ['Tout est prêt : les vraies arriveront comme celle-ci.'],
          path: PAGE,
        }
      : {
          title: 'Avviso di prova',
          lines: ['Tutto pronto: quelli veri arriveranno così.'],
          path: PAGE,
        };
  const byMail = owner.notifyMail && mailReady();
  const [phones, mailed] = await Promise.all([
    toPhones(owner.user.adminDevices, {
      title: letter.title,
      body: letter.lines.join('\n'),
      url: letter.path,
      tag: 'test',
    }),
    byMail ? mail(owner.user.email, letter, lang) : false,
  ]);
  return { phones, mail: mailed, tried: owner.user.adminDevices.length + (byMail ? 1 : 0) };
}

let lastDown = 0;

/**
 * The database cannot say who wants what: every address of the server gets a
 * mail, twice an hour at most. Never throws.
 */
export async function mailWhenDown(now = new Date()): Promise<void> {
  if (!mailReady() || now.getTime() - lastDown < DOWN_EVERY_MS) return;
  lastDown = now.getTime();
  try {
    const first = await redis?.set('noidue:admin:down', now.toISOString(), {
      nx: true,
      px: DOWN_EVERY_MS,
    });
    if (redis && !first) return; // another instance has just written it
  } catch {
    // Redis is down as well: better two mails than none.
  }
  const down = { kind: 'database', detail: {} } as const;
  const letter: Letter = {
    title: alertTitle(down, 'fr'),
    lines: [
      "L'app ne peut plus rien lire ni enregistrer. Ce que les couples écrivent reste sur leur téléphone et repart ensuite.",
      `${alertTitle(down, 'it')}.`,
    ],
    path: PAGE,
  };
  await Promise.all(adminEmails().map((to) => mail(to, letter, 'fr')));
}
