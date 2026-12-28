import { describe, expect, it } from 'vitest';
import type { SupervisionData } from '@/lib/server/noidue/admin/supervision';
import { KINDS, type AlertKind, type AlertView } from './alerts';
import { alertRow, supervisionView } from './supervision-view';

/** 27 December 2026, 21:42 in Rome. */
const NOW = new Date('2026-12-27T20:42:00Z');
const plain = <V>(v: V): V => JSON.parse(JSON.stringify(v).replace(/[\u00A0\u202F]/g, ' ')) as V;

function alert(kind: AlertKind, over: Partial<AlertView> = {}): AlertView {
  return {
    id: 'a1',
    kind,
    ...KINDS[kind],
    detail: {},
    count: 1,
    couples: 0,
    devices: [],
    firstAt: new Date('2026-12-27T18:58:00Z'),
    lastAt: new Date('2026-12-27T20:39:00Z'),
    doneAt: null,
    note: null,
    ...over,
  };
}
const MEDIA = alert('media', {
  detail: { route: 'POST /api/couple/memories', code: 'STORAGE_UNAVAILABLE' },
  count: 37,
  couples: 21,
  devices: ['Android 15 · v1.0.3', 'iPhone · v1.0.3'],
});

const QUIET: SupervisionData = {
  errors503: 0,
  sessions: 1200,
  crashes: { android: 0, ios: 0 },
  onTime: { n: 70, of: 70 },
  open: [],
  done: [],
  services: [
    { id: 'LOGIN', state: 'up' },
    { id: 'SERVER', state: 'up' },
    { id: 'MEDIA', state: 'up' },
    { id: 'PUSH', state: 'up' },
    { id: 'STORE', state: 'off' },
  ],
};
const fr = (d: Partial<SupervisionData>) => plain(supervisionView({ ...QUIET, ...d }, 'fr', NOW));
const itx = (d: Partial<SupervisionData>) => plain(supervisionView({ ...QUIET, ...d }, 'it', NOW));

describe('the line at the top', () => {
  it('says that all is well, only when it is', () => {
    expect(fr({}).status).toEqual({
      fine: true,
      text: 'Tout fonctionne',
      updated: 'Mis à jour à 21:42',
    });
    expect(fr({ open: [MEDIA] }).status).toMatchObject({ fine: false, text: '1 alerte ouverte' });
  });

  it('counts the services in trouble', () => {
    const services = QUIET.services.map((s) =>
      s.id === 'MEDIA' ? { ...s, state: 'degraded' as const } : s,
    );
    const open = [MEDIA, alert('late', { id: 'a2' })];
    expect(fr({ open, services }).status.text).toBe('2 alertes ouvertes · 1 service dégradé');
    expect(itx({ open, services }).status.text).toBe('2 avvisi aperti · 1 servizio degradato');
  });
});

describe('the four numbers', () => {
  const values = (d: Partial<SupervisionData>) => fr(d).kpis.map((k) => [k.value, k.sub]);

  it('on a good week', () => {
    expect(fr({}).kpis.map((k) => k.label)).toEqual([
      'Erreurs 503 (30 jours)',
      'Sessions sans crash',
      'Crashes (7 jours)',
      "Notifications à l'heure",
    ]);
    expect(values({})).toEqual([
      ['0', 'Objectif : zéro'],
      ['100 %', '7 derniers jours'],
      ['0', 'iOS 0 · Android 0'],
      ['100 %', 'Question du soir, à 1 minute près'],
    ]);
  });

  it('never says 100 % after a crash', () => {
    expect(values({ sessions: 5000, crashes: { android: 1, ios: 0 } }).slice(1, 3)).toEqual([
      ['99,9 %', '7 derniers jours'],
      ['1', 'iOS 0 · Android 1'],
    ]);
    expect(values({ sessions: 1000, crashes: { android: 5, ios: 9 } })[1]![0]).toBe('98,6 %');
  });

  it('a crash told before its session is counted does not go below zero', () => {
    expect(values({ sessions: 1, crashes: { android: 2, ios: 0 } })[1]![0]).toBe('0 %');
  });

  it('says why there is no number', () => {
    expect(values({ sessions: 0, onTime: { n: 0, of: 0 } })).toEqual([
      ['0', 'Objectif : zéro'],
      ['—', "Aucune ouverture de l'app sur 7 jours"],
      ['0', 'iOS 0 · Android 0'],
      ['—', 'Aucune envoyée sur 7 jours'],
    ]);
  });
});

describe('the services', () => {
  it('are up, in trouble, or not connected yet', () => {
    const services = QUIET.services.map((s) =>
      s.id === 'PUSH' ? { ...s, state: 'degraded' as const } : s,
    );
    expect(fr({ services }).services).toEqual([
      { name: 'Connexion Apple et Google', state: 'up', label: 'Opérationnel' },
      { name: 'Serveur et base de données', state: 'up', label: 'Opérationnel' },
      { name: 'Stockage des médias', state: 'up', label: 'Opérationnel' },
      { name: 'Notifications', state: 'degraded', label: 'Dégradé' },
      { name: 'Abonnements des stores', state: 'off', label: 'Pas encore branché' },
    ]);
  });
});

describe('an alert in the list', () => {
  const row = (a: AlertView, lang: 'fr' | 'it' = 'fr') => plain(alertRow(a, lang, NOW));

  it('says what, how many times, since when and how many couples', () => {
    expect(row(MEDIA)).toMatchObject({
      id: 'a1',
      severity: 'CRIT',
      severityName: 'Critique',
      title: 'Le stockage des photos et vidéos ne répond pas',
      meta: '37 fois depuis 19:58 · 21 couples concernés · Stockage des médias',
      done: null,
    });
    expect(row(MEDIA, 'it').meta).toBe(
      '37 volte dalle 19:58 · 21 coppie coinvolte · Archivio media',
    );
  });

  it('a single time says when; nobody counted is left out', () => {
    const once = alert('crash', {
      detail: { platform: 'ios' },
      lastAt: new Date('2026-12-27T17:12:00Z'),
      firstAt: new Date('2026-12-27T17:12:00Z'),
    });
    expect(row(once).meta).toBe("aujourd'hui à 18:12 · L'app elle-même");
    expect(row({ ...once, couples: 1 }).meta).toBe(
      "aujourd'hui à 18:12 · 1 couple concerné · L'app elle-même",
    );
  });

  it('beyond a thousand, couples are no longer told apart', () => {
    const many = { ...MEDIA, couples: 1000 };
    expect(row(many).meta).toContain('1 000 couples concernés ou plus');
    expect(row(many, 'it').meta).toContain('1.000 coppie coinvolte o più');
    expect(row(many).facts.find((f) => f.label === 'Couples concernés')?.value).toBe(
      '1 000 ou plus',
    );
  });

  it('done, it says when and keeps the note', () => {
    const done = (iso: string, note: string | null = null) =>
      row({ ...MEDIA, doneAt: new Date(iso), note });
    expect(done('2026-12-27T20:43:00Z').done).toBe('Traitée à 21:43');
    expect(done('2026-12-26T12:00:00Z').done).toBe('Traitée hier');
    expect(done('2026-12-09T12:00:00Z', 'corrigé dans la v1.0.4')).toMatchObject({
      done: 'Traitée le 9 déc.',
      note: 'corrigé dans la v1.0.4',
    });
    expect(row({ ...MEDIA, doneAt: new Date('2026-12-08T12:00:00Z') }, 'it').done).toBe(
      "Risolto l'8 dic",
    );
  });
});

describe('the detail of an alert', () => {
  it('gives the facts, then where to look', () => {
    const d = plain(alertRow(MEDIA, 'fr', NOW));
    expect(d.facts).toEqual([
      { label: 'Première fois', value: '27/12 · 19:58' },
      { label: 'Dernière fois', value: '27/12 · 21:39' },
      { label: 'Nombre de fois', value: '37' },
      { label: 'Couples concernés', value: '21' },
      { label: 'Appareils', value: 'Android 15 · v1.0.3, iPhone · v1.0.3' },
      { label: 'Service', value: 'Stockage des médias' },
      { label: 'Où', value: 'POST /api/couple/memories · STORAGE_UNAVAILABLE' },
    ]);
    expect(d.hint).toMatch(/^Piste : vérifier l'état du stockage/);
  });

  it('says what nobody can know', () => {
    const facts = plain(alertRow(alert('crash', { detail: { app: '1.0.0' } }), 'it', NOW)).facts;
    expect(facts.slice(3)).toEqual([
      { label: 'Coppie coinvolte', value: 'Non contate' },
      { label: 'Dispositivi', value: '—' },
      { label: 'Servizio', value: "L'app stessa" },
      { label: 'Dove', value: 'v1.0.0' },
    ]);
    // Nothing to say about where: no empty line.
    expect(alertRow(alert('lost'), 'fr', NOW).facts.map((f) => f.label)).not.toContain('Où');
  });
});
