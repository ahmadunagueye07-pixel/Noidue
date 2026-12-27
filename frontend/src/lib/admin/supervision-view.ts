// La supervision, prête à écrire : l'état général, les quatre nombres, les
// alertes avec leurs faits, les services.
import type {
  ServiceId,
  ServiceState,
  SupervisionData,
} from '@/lib/server/noidue/admin/supervision';
import {
  alertHint,
  alertTitle,
  alertWhere,
  serviceName,
  severityName,
  type Lang,
} from './alert-texts';
import { MAX_SEEN, type AlertView, type Severity } from './alerts';
import { formats, NONE } from './format';
import { T } from './texts';
import type { Kpi } from './view';

export interface AlertRow {
  id: string;
  severity: Severity;
  severityName: string;
  title: string;
  /** « 37 fois depuis 19:58 · 21 couples concernés · Stockage des médias ». */
  meta: string;
  facts: { label: string; value: string }[];
  hint: string;
  /** « Traitée à 21:43 »; null while it is open. */
  done: string | null;
  note: string | null;
}

export interface SupervisionView {
  status: { fine: boolean; text: string; updated: string };
  kpis: Kpi[];
  open: AlertRow[];
  done: AlertRow[];
  services: { name: string; state: ServiceState; label: string }[];
}

export function alertRow(a: AlertView, lang: Lang, now: Date): AlertRow {
  const t = T[lang].sup;
  const f = formats(lang);
  const countless = a.couples >= MAX_SEEN ? ` ${t.orMore}` : '';
  const where = alertWhere(a, lang);

  function doneText(at: Date): string {
    const was = f.ago(at, now);
    if (was.near === 'today') return t.doneAt(f.time(at));
    return was.near === 'yesterday' ? t.doneYesterday : t.doneOn(f.on(was.day));
  }

  return {
    id: a.id,
    severity: a.severity,
    severityName: severityName(a.severity, lang),
    title: alertTitle(a, lang),
    meta: [
      a.count === 1 ? f.when(a.lastAt, now) : `${t.times(a.count)} ${f.since(a.firstAt, now)}`,
      a.couples > 0 && `${t.hit(a.couples)}${countless}`,
      serviceName(a.service, lang),
    ]
      .filter(Boolean)
      .join(' · '),
    facts: [
      { label: t.first, value: f.stamp(a.firstAt) },
      { label: t.last, value: f.stamp(a.lastAt) },
      { label: t.count, value: f.n(a.count) },
      {
        label: t.couples,
        value: a.couples === 0 ? t.notCounted : `${f.n(a.couples)}${countless}`,
      },
      { label: t.devices, value: a.devices.join(', ') || NONE },
      { label: t.service, value: serviceName(a.service, lang) },
      ...(where ? [{ label: t.where, value: where }] : []),
    ],
    hint: alertHint(a, lang),
    done: a.doneAt && doneText(a.doneAt),
    note: a.note,
  };
}

export function supervisionView(d: SupervisionData, lang: Lang, now: Date): SupervisionView {
  const t = T[lang].sup;
  const f = formats(lang);
  const { android, ios } = d.crashes;
  const degraded = d.services.filter((s) => s.state === 'degraded').length;
  const nameOf = (id: ServiceId) => (id === 'STORE' ? t.store : serviceName(id, lang));
  const labels: Record<ServiceState, string> = {
    up: t.up,
    degraded: t.degradedState,
    off: t.off,
  };

  return {
    status: {
      fine: d.open.length === 0,
      text:
        d.open.length === 0
          ? t.fine
          : [t.open(d.open.length), degraded > 0 && t.degraded(degraded)]
              .filter(Boolean)
              .join(' · '),
      updated: t.updated(f.time(now)),
    },
    kpis: [
      { label: t.errors, value: f.n(d.errors503), sub: t.goal },
      {
        label: t.crashFree,
        value: f.percent({ n: Math.max(0, d.sessions - android - ios), of: d.sessions }, 1),
        sub: d.sessions === 0 ? t.noSession : t.last7,
      },
      {
        label: t.crashes,
        value: f.n(android + ios),
        sub: `iOS ${f.n(ios)} · Android ${f.n(android)}`,
      },
      {
        label: t.onTime,
        value: f.percent(d.onTime),
        sub: d.onTime.of === 0 ? t.noneSent : t.onTimeSub,
      },
    ],
    open: d.open.map((a) => alertRow(a, lang, now)),
    done: d.done.map((a) => alertRow(a, lang, now)),
    services: d.services.map(({ id, state }) => ({
      name: nameOf(id),
      state,
      label: labels[state],
    })),
  };
}
