import { describe, expect, it } from 'vitest';
import type { DashboardData } from '@/lib/server/noidue/admin/dashboard';
import { dashboardView, type Chart, type Threshold } from './dashboard-view';
import { bandOf } from './view';

/** 27 December 2026, 21:42 in Rome. */
const NOW = new Date('2026-12-27T20:42:00Z');
const plain = <V>(v: V): V => JSON.parse(JSON.stringify(v).replace(/[\u00A0\u202F]/g, ' ')) as V;

const BETA: DashboardData = {
  stage: 'beta',
  day: '2026-12-27',
  dayNumber: 12,
  users: 20,
  alone: 0,
  couples: 10,
  premium: 6,
  trial: 3,
  before: null,
  still: 8,
  today: 7,
  flames: 7,
  day7: 6,
  day14: null,
  days: 12,
  bothPerCouple: 8.42,
  moods: 1196,
  projects: 23,
  steps: 41,
  errors503: 0,
  withProject: { n: 9, of: 10 },
  kept30: { n: 0, of: 0 },
  series: [10, 10, 9, 10, 9, 8, 9, 8, 7, 8, 7, 7],
  months: [],
};
const EMPTY: DashboardData = {
  ...BETA,
  dayNumber: null,
  users: 0,
  couples: 0,
  premium: 0,
  trial: 0,
  still: 0,
  today: 0,
  flames: 0,
  day7: null,
  days: 0,
  bothPerCouple: null,
  moods: 0,
  projects: 0,
  steps: 0,
  withProject: { n: 0, of: 0 },
  series: [],
};
const LIVE: DashboardData = {
  ...BETA,
  stage: 'production',
  dayNumber: 163,
  users: 2122,
  alone: 122,
  couples: 1000,
  premium: 120,
  trial: 80,
  before: { users: 2000, couples: 940 },
  still: 684,
  today: 400,
  flames: 512,
  day7: null,
  days: 30,
  bothPerCouple: 17.33,
  withProject: { n: 860, of: 1000 },
  kept30: { n: 61, of: 100 },
  series: Array.from({ length: 30 }, (_, k) => (k === 10 ? 500 : 400)),
  months: [
    {
      number: 2,
      from: '2026-08-17',
      to: '2026-09-16',
      current: false,
      premium: null,
      kept30: { n: 0, of: 0 },
    },
    {
      number: 3,
      from: '2026-09-17',
      to: '2026-10-16',
      current: false,
      premium: 90,
      kept30: { n: 58, of: 100 },
    },
    {
      number: 6,
      from: '2026-12-17',
      to: '2026-12-27',
      current: true,
      premium: 1200,
      kept30: { n: 61, of: 100 },
    },
  ],
};

const fr = (d: DashboardData) => plain(dashboardView(d, 'fr', NOW));
const itx = (d: DashboardData) => plain(dashboardView(d, 'it', NOW));
const kpis = (v: ReturnType<typeof fr>) => v.kpis.map((k) => [k.label, k.value, k.sub]);
const facts = (v: ReturnType<typeof fr>) =>
  Object.fromEntries(v.facts.map((x) => [x.label, x.value]));
const goal = (d: DashboardData, i: number): [string, Threshold['state']] => {
  const t = fr(d).goals[i]!;
  return [t.now, t.state];
};
const chart = (d: DashboardData) => {
  const c = fr(d).chart;
  if ('why' in c) throw new Error(c.why);
  return c as Chart;
};

describe('the beta, day after day', () => {
  it('says which day it is, and the four numbers first', () => {
    const v = fr(BETA);
    expect(v.subtitle).toBe('Bêta fermée · jour 12 sur 14');
    expect(kpis(v)).toEqual([
      ['Utilisateurs', '20', '10 couples, tous reliés'],
      ['Couples encore actifs', '8 sur 10', 'Seuil au jour 14 : 5 sur 10'],
      ["Chiffre d'affaires du mois", '0 €', 'Pas de paiement pendant la bêta'],
      ['Conversion essai → payant', '—', 'Mesurée après le lancement'],
    ]);
    expect(kpis(itx(BETA)).slice(0, 2)).toEqual([
      ['Utenti', '20', '10 coppie, tutte collegate'],
      ['Coppie ancora attive', '8 su 10', 'Soglia al giorno 14: 5 su 10'],
    ]);
  });

  it('« au moins 1 sur 2 » of nine couples is five', () => {
    expect(fr({ ...BETA, couples: 9, still: 4 }).kpis[1]!.sub).toBe('Seuil au jour 14 : 5 sur 9');
  });

  it('names those who wait for their partner', () => {
    const waiting = (alone: number) => fr({ ...BETA, users: 20 + alone, alone }).kpis[0]!.sub;
    expect(waiting(1)).toBe('dont 1 en attente de son partenaire');
    expect(waiting(3)).toBe('dont 3 en attente de leur partenaire');
    expect(fr({ ...BETA, users: 2, couples: 1 }).kpis[0]!.sub).toBe('1 couple, relié');
  });

  it('reads the four thresholds of the specification', () => {
    expect(fr(BETA).goals).toEqual([
      {
        label: 'Couples actifs au jour 14',
        target: 'Au moins 1 couple sur 2',
        now: '8 sur 10 au jour 12',
        state: 'reached',
        status: 'Atteint',
      },
      {
        label: 'Flammes vivantes, du jour 7 au jour 14',
        target: 'En hausse ou stables',
        now: '6 → 7',
        state: 'reached',
        status: 'Atteint',
      },
      {
        label: "Projets créés à l'inscription",
        target: 'Au moins 1 par couple',
        now: '9 couples sur 10',
        state: 'notYet',
        status: 'Pas encore',
      },
      {
        label: 'Erreurs 503 sur la boucle complète',
        target: 'Zéro tolérée',
        now: '0',
        state: 'reached',
        status: 'Atteint',
      },
    ]);
  });

  it('half of the couples is enough, less is not', () => {
    expect(goal({ ...BETA, still: 5 }, 0)[1]).toBe('reached');
    expect(goal({ ...BETA, still: 4 }, 0)[1]).toBe('notYet');
  });

  it('compares the flames only from the day after the seventh', () => {
    expect(goal({ ...BETA, dayNumber: 5, days: 5, flames: 4, day7: null }, 1)).toEqual([
      '4 au jour 5',
      'waiting',
    ]);
    expect(goal({ ...BETA, dayNumber: 7, days: 7, flames: 6, day7: 6 }, 1)).toEqual([
      '6 au jour 7',
      'waiting',
    ]);
    expect(goal({ ...BETA, flames: 5 }, 1)).toEqual(['6 → 5', 'notYet']);
    // Nobody left is stable, but it is no success.
    expect(goal({ ...BETA, day7: 0, flames: 0 }, 1)).toEqual(['0 → 0', 'notYet']);
  });

  it('every couple must have its project', () => {
    expect(goal({ ...BETA, withProject: { n: 10, of: 10 } }, 2)).toEqual([
      '10 couples sur 10',
      'reached',
    ]);
    expect(goal({ ...BETA, withProject: { n: 0, of: 0 } }, 2)).toEqual(['—', 'waiting']);
  });

  it('one 503 is one too many', () => {
    expect(goal({ ...BETA, errors503: 2 }, 3)).toEqual(['2', 'notYet']);
  });

  it('tells the evenings', () => {
    expect(facts(fr(BETA))).toEqual({
      "Couples actifs aujourd'hui": '7 sur 10',
      'Flammes vivantes': '7 (6 au jour 7)',
      'Jours complétés à deux, en moyenne': '8,4 sur 12',
      'Météos posées': '1 196',
      'Projets créés': '23',
      'Étapes de projet cochées': '41',
    });
    expect(facts(fr({ ...BETA, dayNumber: 7, days: 7 }))['Flammes vivantes']).toBe('7');
    expect(facts(itx(BETA))['Fiamme vive']).toBe('7 (6 al giorno 7)');
  });

  it('draws one bar a day, and the line at half of the couples', () => {
    const c = chart(BETA);
    expect(c).toMatchObject({ now: "Aujourd'hui : 7 sur 10", from: 'jour 1', threshold: 50 });
    expect(c.bars).toHaveLength(12);
    expect(c.bars[2]).toEqual({ label: 'Jour 3', date: '18 déc.', value: '9', size: 90 });
    expect(c.bars[11]).toEqual({ label: "Aujourd'hui", date: '27 déc.', value: '7', size: 70 });
  });

  it('keeps the bars inside when couples have left since', () => {
    const c = chart({ ...BETA, couples: 8, today: 7 });
    expect(Math.max(...c.bars.map((b) => b.size))).toBe(100);
    expect(c.threshold).toBe(40);
  });

  it('has no monthly review', () => {
    expect(fr(BETA).review).toBeNull();
  });
});

describe('the first day, and before it', () => {
  const FIRST: DashboardData = {
    ...BETA,
    dayNumber: 1,
    days: 1,
    still: 6,
    day7: null,
    flames: 2,
    series: [6],
    withProject: { n: 4, of: 10 },
  };

  it('waits for the first evening instead of judging it', () => {
    const v = fr(FIRST);
    expect(v.subtitle).toBe('Bêta fermée · jour 1 sur 14');
    expect(kpis(v)[1]).toEqual(['Couples encore actifs', '—', 'Mesuré à partir du jour 2']);
    expect(v.goals.map((g) => [g.now, g.state])).toEqual(Array(4).fill(['—', 'waiting']));
    expect(v.facts.map((x) => x.value)).toEqual(Array(6).fill('—'));
    expect(v.chart).toEqual({
      why: 'Premier jour de la bêta : les premiers chiffres arrivent demain matin, après le premier rituel du soir.',
    });
  });

  it('does not wait to say that something broke', () => {
    expect(goal({ ...FIRST, errors503: 1 }, 3)).toEqual(['1', 'notYet']);
  });

  it('is calm when nobody came yet', () => {
    for (const lang of ['fr', 'it'] as const) {
      const v = plain(dashboardView(EMPTY, lang, NOW));
      expect(v.goals.every((g) => g.state === 'waiting')).toBe(true);
      expect(v.accounts.map((a) => [a.value, a.percent, a.size])).toEqual(
        Array(3).fill(['0', '—', 0]),
      );
    }
    const v = fr(EMPTY);
    expect(v.subtitle).toBe('Bêta fermée · pas encore commencée');
    expect(kpis(v)[0]).toEqual(['Utilisateurs', '0', "Aucun compte pour l'instant"]);
    expect(kpis(v)[1]!.slice(1)).toEqual(['—', "Aucun couple relié pour l'instant"]);
    expect(v.chart).toEqual({
      why: 'Les chiffres arrivent au lendemain du premier jour de la bêta.',
    });
  });

  it('no couple left on a later day: nothing to divide', () => {
    const v = fr({ ...EMPTY, dayNumber: 5, days: 5, series: [1, 1, 0, 0, 0], users: 1, alone: 1 });
    expect(kpis(v)[1]!.slice(1)).toEqual(['—', "Aucun couple relié pour l'instant"]);
    expect(v.goals[0]).toMatchObject({ now: '—', state: 'waiting' });
    expect(facts(v)["Couples actifs aujourd'hui"]).toBe('—');
    expect(JSON.stringify(v)).not.toMatch(/NaN|Infinity|0 sur 0/);
  });
});

describe('the fourteenth day and after', () => {
  const OVER: DashboardData = {
    ...BETA,
    dayNumber: 17,
    days: 17,
    still: 3,
    flames: 2,
    today: 2,
    day14: { still: { n: 6, of: 9 }, flames: 8 },
    series: [...BETA.series, 7, 6, 5, 3, 2],
  };

  it('judges the numbers of the fourteenth day, not those of today', () => {
    const v = fr(OVER);
    expect(v.subtitle).toBe('Bêta fermée · jour 17, après les 14 jours prévus');
    expect(kpis(v)[1]).toEqual(['Couples encore actifs', '3 sur 10', 'Au jour 14 : 6 sur 9']);
    expect(goal(OVER, 0)).toEqual(['6 sur 9 au jour 14', 'reached']);
    expect(goal(OVER, 1)).toEqual(['6 → 8', 'reached']);
    expect(fr({ ...OVER, dayNumber: 14, days: 14 }).subtitle).toBe('Bêta fermée · jour 14 sur 14');
  });

  it('after a month the first bar is no longer the first day', () => {
    const c = chart({ ...OVER, dayNumber: 40, days: 40, series: Array(30).fill(4) as number[] });
    expect(c.from).toBe('jour 11');
    expect(c.bars[0]).toMatchObject({ label: 'Jour 11', date: '28 nov.' });
  });
});

describe('the production', () => {
  it('counts what exists, and says when the rest will come', () => {
    const v = fr(LIVE);
    expect(v.subtitle).toBe('30 derniers jours · mis à jour à 21:42');
    expect(kpis(v)).toEqual([
      ['Utilisateurs', '2 122', 'dont 122 en attente de leur partenaire'],
      ['Couples reliés', '1 000', '68 % actifs cette semaine'],
      ["Chiffre d'affaires du mois", '—', 'À venir avec les abonnements des stores'],
      ['Conversion essai → payant', '—', 'À venir avec les abonnements des stores'],
    ]);
    expect(v.kpis.map((k) => k.trend)).toEqual([
      { up: true, text: '+6,1 % sur 30 jours' },
      { up: true, text: '+60 sur 30 jours' },
      undefined,
      undefined,
    ]);
    expect(v.goals).toEqual([]);
  });

  it('a trend can go down, stay the same, or not exist yet', () => {
    const trend = (users: number, before: DashboardData['before']) =>
      fr({ ...LIVE, users, before }).kpis[0]!.trend;
    expect(trend(900, { users: 1000, couples: 0 })).toEqual({
      up: false,
      text: '−10 % sur 30 jours',
    });
    expect(trend(1000, { users: 1000, couples: 0 })).toEqual({
      up: null,
      text: 'Stable sur 30 jours',
    });
    // A percentage of a handful of people says nothing.
    expect(trend(12, { users: 4, couples: 0 })).toEqual({ up: true, text: '+8 sur 30 jours' });
    expect(trend(12, null)).toBeUndefined();
  });

  it('splits the accounts: two for each couple', () => {
    expect(fr(LIVE).accounts).toEqual([
      {
        id: 'premium',
        label: 'Premium',
        sub: '120 couples',
        value: '240',
        percent: '11 %',
        size: 11.3,
      },
      {
        id: 'trial',
        label: 'En essai',
        sub: '80 couples',
        value: '160',
        percent: '8 %',
        size: 7.5,
      },
      {
        id: 'free',
        label: 'Gratuits',
        sub: '800 couples et 122 comptes sans partenaire',
        value: '1 722',
        percent: '81 %',
        size: 81.1,
      },
    ]);
    expect(fr(BETA).accounts.map((a) => a.sub)).toEqual([
      '6 couples, grâce aux codes bêta',
      '3 couples',
      '1 couple',
    ]);
    expect(
      fr({ ...BETA, premium: 0, trial: 0, couples: 0, users: 4, alone: 4 }).accounts[2]!.sub,
    ).toBe('4 comptes sans partenaire');
    expect(fr({ ...BETA, premium: 10, trial: 0 }).accounts.map((a) => [a.sub, a.size])).toEqual([
      ['10 couples, grâce aux codes bêta', 100],
      ['0 couple', 0],
      ['0 couple', 0],
    ]);
  });

  it('tells the evenings of the last 30 days', () => {
    expect(facts(fr(LIVE))).toEqual({
      'Couples actifs (7 jours)': '684 · 68 %',
      'Flammes vivantes': '512',
      'Jours complétés à deux, en moyenne (30 jours)': '17,3',
      'Rétention à 30 jours': '61 %',
      'Météos posées (30 jours)': '1 196',
      'Projets créés (30 jours)': '23',
      "Couples avec un projet dès l'inscription": '86 %',
      'Étapes de projet cochées (30 jours)': '41',
    });
    const early = fr({ ...LIVE, kept30: { n: 0, of: 0 }, couples: 0, still: 0 });
    expect(early.facts[3]).toEqual({
      label: 'Rétention à 30 jours',
      value: '—',
      why: 'Mesurée 30 jours après les premiers couples',
    });
    expect(early.facts[0]!.value).toBe('0');
  });

  it('draws the last 30 days with their dates, and no threshold', () => {
    const c = chart(LIVE);
    expect(c).toMatchObject({ now: "Aujourd'hui : 400", from: '28 nov.', threshold: null });
    expect(c.bars[0]).toEqual({ label: 'Il y a 29 j', date: '28 nov.', value: '400', size: 72.7 });
    expect(c.bars[10]!.size).toBe(90.9);
    const flat = chart({ ...LIVE, series: Array(30).fill(0) as number[] });
    expect(flat.bars.every((b) => b.size === 0)).toBe(true);
  });

  it('reviews each month since the launch', () => {
    const none = '—';
    expect(fr(LIVE).review).toEqual([
      {
        month: 'Mois 2',
        range: '17 août – 16 sept.',
        note: null,
        current: false,
        cells: [none, none, none, none, none],
      },
      {
        month: 'Mois 3',
        range: '17 sept. – 16 oct.',
        note: 'Décision prix',
        current: false,
        cells: ['90', none, none, '58 %', none],
      },
      {
        month: 'Mois 6',
        range: '17 déc. – 27 déc.',
        note: 'En cours',
        current: true,
        cells: ['1 200', none, none, '61 %', none],
      },
    ]);
    const third = { ...LIVE.months[2]!, number: 3 };
    expect(fr({ ...LIVE, months: [third] }).review![0]!.note).toBe('En cours · Décision prix');
    expect(fr({ ...LIVE, months: [] }).review).toEqual([]);
  });
});

describe('the band above the pages', () => {
  const at = (stage: 'beta' | 'production', trial: boolean) => ({ stage, trial, otherUrl: null });
  it('says where these numbers come from', () => {
    expect(
      plain([bandOf(at('beta', false), 10, 'fr'), bandOf(at('beta', false), 1, 'it')]),
    ).toEqual([
      'Environnement bêta : 10 couples testeurs. Ces données ne passent jamais en production.',
      'Ambiente beta: 1 coppia tester. Questi dati non passano mai in produzione.',
    ]);
    expect(bandOf(at('production', false), 10, 'fr')).toBeNull();
    for (const stage of ['beta', 'production'] as const)
      expect(plain(bandOf(at(stage, true), 3, 'fr'))).toBe(
        "Serveur d'essai : les deux vues montrent les mêmes comptes d'essai (3 couples).",
      );
  });
});
