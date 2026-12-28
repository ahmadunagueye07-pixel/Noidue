// Le tableau de bord, prêt à écrire : chaque nombre avec ses mots. Ce qui
// n'est pas mesuré s'écrit « — » et dit pourquoi ; rien n'est jugé avant
// l'heure, sauf une panne.
import type { DashboardData, MonthReview, Share } from '@/lib/server/noidue/admin/dashboard';
import { addDays } from '@/lib/server/noidue/day';
import type { Lang } from './alert-texts';
import { formats, NONE } from './format';
import { T } from './texts';
import { outOf100, trendOf, type Fact, type Kpi } from './view';

/** The closed beta: two weeks, compared one with the other. */
const [WEEK_ONE, WEEK_TWO] = [7, 14];

export interface Threshold {
  label: string;
  target: string;
  now: string;
  state: 'reached' | 'notYet' | 'waiting';
  status: string;
}

export interface Account {
  id: 'premium' | 'trial' | 'free';
  label: string;
  sub: string;
  value: string;
  percent: string;
  /** Its part of the bar, out of 100. */
  size: number;
}

export interface Bar {
  label: string;
  date: string;
  value: string;
  size: number;
}

export interface Chart {
  now: string;
  from: string;
  /** Height of the line, out of 100. */
  threshold: number | null;
  bars: Bar[];
}

export interface MonthRow {
  month: string;
  range: string;
  note: string | null;
  current: boolean;
  /** Premium, net revenue, conversion, retention, cancellations. */
  cells: string[];
}

export interface DashboardView {
  subtitle: string;
  kpis: Kpi[];
  goals: Threshold[];
  accounts: Account[];
  facts: Fact[];
  chart: Chart | { why: string };
  review: MonthRow[] | null;
}

export function dashboardView(d: DashboardData, lang: Lang, now: Date): DashboardView {
  const t = T[lang];
  const b = t.board;
  const f = formats(lang);
  const beta = d.stage === 'beta';
  /** The first evening has not been lived to its end. */
  const early = d.dayNumber === null || d.dayNumber === 1;
  const day = d.dayNumber ?? 0;
  const couples: Share = { n: d.still, of: d.couples };

  const users: Kpi = {
    label: b.users,
    value: f.n(d.users),
    sub: d.users === 0 ? b.noUser : d.alone > 0 ? b.alone(d.alone) : b.allLinked(d.couples),
  };

  const stillGoal = d.day14
    ? b.stillAtEnd(f.share(d.day14.still))
    : b.stillGoal(f.share({ n: Math.ceil(d.couples / 2), of: d.couples }));
  const still: Kpi =
    d.couples === 0
      ? { label: b.still, value: NONE, sub: b.noCouple }
      : early
        ? { label: b.still, value: NONE, sub: b.stillLater }
        : { label: b.still, value: f.share(couples), sub: stillGoal };

  const kpis: Kpi[] = beta
    ? [
        users,
        still,
        { label: b.revenue, value: f.euros(0), sub: b.noPayment },
        { label: b.conversion, value: NONE, sub: b.afterLaunch },
      ]
    : [
        { ...users, trend: trendOf(lang, d.users, d.before?.users, true) },
        {
          label: b.linked,
          value: f.n(d.couples),
          sub: d.couples === 0 ? b.noCouple : b.week(f.percent(couples)),
          trend: trendOf(lang, d.couples, d.before?.couples),
        },
        { label: b.revenue, value: NONE, sub: t.soon },
        { label: b.conversion, value: NONE, sub: t.soon },
      ];

  return {
    subtitle: !beta
      ? b.production(f.time(now))
      : d.dayNumber === null
        ? b.betaSoon
        : day > WEEK_TWO
          ? b.betaOver(day)
          : b.beta(day),
    kpis,
    goals: beta ? goals() : [],
    accounts: accounts(),
    facts: beta ? betaFacts() : productionFacts(),
    chart: chart(),
    review: beta ? null : d.months.map(month),
  };

  function goals(): Threshold[] {
    const goal = ([label, target]: string[], now: string, reached: boolean | null): Threshold => {
      const state = reached === null ? 'waiting' : reached ? 'reached' : 'notYet';
      return { label: label ?? '', target: target ?? '', now, state, status: b[state] };
    };

    const active = d.day14?.still ?? couples;
    const flames = d.day14?.flames ?? d.flames;
    const { n: begun, of: all } = d.withProject;
    return [
      early || active.of === 0
        ? goal(b.goalActive, NONE, null)
        : goal(
            b.goalActive,
            b.atDay(f.share(active), Math.min(day, WEEK_TWO)),
            active.n * 2 >= active.of,
          ),
      early
        ? goal(b.goalFlames, NONE, null)
        : day <= WEEK_ONE || d.day7 === null
          ? goal(b.goalFlames, b.atDay(f.n(d.flames), day), null)
          : goal(
              b.goalFlames,
              `${f.n(d.day7)} → ${f.n(flames)}`,
              // Nobody left is stable too.
              flames >= d.day7 && flames > 0,
            ),
      early || all === 0
        ? goal(b.goalProjects, NONE, null)
        : goal(b.goalProjects, b.projectsNow(begun, all), begun >= all),
      d.errors503 > 0
        ? goal(b.goalErrors, f.n(d.errors503), false)
        : goal(b.goalErrors, early ? NONE : f.n(0), early ? null : true),
    ];
  }

  function accounts(): Account[] {
    const free = d.couples - d.premium - d.trial;
    const row = (id: Account['id'], label: string, n: number, sub: string): Account => ({
      id,
      label,
      sub,
      value: f.n(n),
      percent: f.percent({ n, of: d.users }),
      size: outOf100(n, d.users),
    });
    return [
      row(
        'premium',
        t.premium,
        2 * d.premium,
        beta && d.premium > 0 ? b.withCodes(t.couples(d.premium)) : t.couples(d.premium),
      ),
      row('trial', b.trial, 2 * d.trial, t.couples(d.trial)),
      row(
        'free',
        b.free,
        2 * free + d.alone,
        d.alone === 0
          ? t.couples(free)
          : free === 0
            ? b.aloneOnly(d.alone)
            : b.and(t.couples(free), b.aloneOnly(d.alone)),
      ),
    ];
  }

  function betaFacts(): Fact[] {
    const { bothPerCouple: both, day7 } = d;
    const rows: [string, string][] = [
      [b.activeToday, d.couples === 0 ? NONE : f.share({ n: d.today, of: d.couples })],
      [
        b.flames,
        day > WEEK_ONE && day7 !== null ? b.flamesSince(f.n(d.flames), f.n(day7)) : f.n(d.flames),
      ],
      [b.both, both === null ? NONE : f.outOf(f.one(both), d.days)],
      [b.moods, f.n(d.moods)],
      [b.projects, f.n(d.projects)],
      [b.steps, f.n(d.steps)],
    ];
    return rows.map(([label, value]) => ({ label, value: early ? NONE : value }));
  }

  function productionFacts(): Fact[] {
    const { bothPerCouple: both } = d;
    return [
      {
        label: b.activeWeek,
        value: d.couples === 0 ? f.n(0) : `${f.n(d.still)} · ${f.percent(couples)}`,
      },
      { label: b.flames, value: f.n(d.flames) },
      { label: b.both30, value: both === null ? NONE : f.one(both) },
      d.kept30.of === 0
        ? { label: b.kept, value: NONE, why: b.keptLater }
        : { label: b.kept, value: f.percent(d.kept30) },
      { label: b.moods30, value: f.n(d.moods) },
      { label: b.projects30, value: f.n(d.projects) },
      { label: b.withProject, value: f.percent(d.withProject) },
      { label: b.steps30, value: f.n(d.steps) },
    ];
  }

  function chart(): DashboardView['chart'] {
    if (beta && d.dayNumber === null) return { why: b.notStarted };
    if (beta && early) return { why: b.firstDay };
    const length = d.series.length;
    const most = Math.max(0, ...d.series);
    const top = beta ? Math.max(most, d.couples) : most * 1.1;
    const dateOf = (i: number) => f.near(addDays(d.day, i + 1 - length), d.day);
    return {
      now: b.todayIs(beta && d.couples > 0 ? f.share({ n: d.today, of: d.couples }) : f.n(d.today)),
      from: beta ? b.axisDay(day - length + 1) : dateOf(0),
      threshold: beta && d.couples > 0 ? outOf100(d.couples / 2, top) : null,
      bars: d.series.map((value, i) => ({
        label:
          i === length - 1 ? b.today : beta ? b.day(day - length + 1 + i) : b.ago(length - 1 - i),
        date: dateOf(i),
        value: f.n(value),
        size: outOf100(value, top),
      })),
    };
  }

  function month(m: MonthReview): MonthRow {
    const notes = [m.current && b.running, m.number === 3 && b.price].filter(Boolean);
    return {
      month: b.month(m.number),
      range: `${f.near(m.from, d.day)} – ${f.near(m.to, d.day)}`,
      note: notes.length === 0 ? null : notes.join(' · '),
      current: m.current,
      cells: [m.premium === null ? NONE : f.n(m.premium), NONE, NONE, f.percent(m.kept30), NONE],
    };
  }
}
