import { describe, expect, it } from 'vitest';
import type { GiochiDTO, LifeProjectDTO, MoodBlock } from '../api/types';
import { buildRow, listenRow, playRow } from './pilastri';

const mood = (v: Partial<MoodBlock>): MoodBlock => ({
  mine: null,
  partner: null,
  sky: null,
  partnerLow: false,
  week: [],
  ...v,
});

describe('listenRow: how the two of us feel', () => {
  it('nobody has chosen: a question to me', () => {
    expect(listenRow(null, 'Marco')).toMatchObject({
      label: 'Ascoltarsi',
      title: 'Come stai, oggi?',
      line: 'Scegli il tuo meteo: lo vedrà anche Marco.',
      icon: { sky: 'cloud-sun' },
    });
  });

  it('one of us has', () => {
    expect(listenRow(mood({ mine: 'SERENO' }), 'Marco')).toMatchObject({
      title: 'Il tuo meteo: sereno',
      line: 'Marco non ha ancora scelto il suo.',
      icon: { mood: 'SERENO' },
    });
    expect(listenRow(mood({ partner: 'STANCO' }), 'Marco')).toMatchObject({
      title: 'Il meteo di Marco: stanco',
      line: 'E tu, come stai?',
      icon: { mood: 'STANCO' },
    });
  });

  it('both have: our sky', () => {
    const m = mood({
      mine: 'SERENO',
      partner: 'STANCO',
      sky: { testo: 'Sereno, con qualche nuvola dolce', icona: 'cloud-sun' },
    });
    expect(listenRow(m, 'Marco')).toMatchObject({
      title: 'Sereno, con qualche nuvola dolce',
      line: 'Tu: sereno · Marco: stanco',
      icon: { sky: 'cloud-sun' },
    });
  });
});

const giochi: GiochiDTO = {
  day: '2026-12-26',
  premium: false,
  premiumUntil: null,
  firstTime: false,
  playedToday: [],
  hasCasaProject: false,
  games: ['scegli', 'casa'].map((id) => ({
    id,
    name: id === 'casa' ? 'Casa dei sogni' : 'Scegli tu',
    icon: 'x',
    tint: 'rose' as const,
    min: 5,
    tags: ['Dolci'],
    premium: false,
    rule: '…',
  })),
  partite: [],
  ultime: {},
  sfida: {
    title: 'Tre cene senza telefono',
    text: '…',
    week: '2026-12-21',
    unit: 'SERA',
    days: ['2026-12-22'],
    target: 3,
  },
};
const partita = (
  gameId: string,
  state: GiochiDTO['partite'][number]['state'],
  partnerSealed = false,
) => ({ id: gameId, gameId, state, partnerSealed });

describe('playRow: what to play together', () => {
  it('a game that waits for me comes first, with who is waiting', () => {
    const v = { ...giochi, partite: [partita('scegli', 'PLAY', true), partita('casa', 'WAIT')] };
    expect(playRow(v, 'Marco')).toMatchObject({
      label: 'Giocare',
      title: 'Marco ti aspetta in Scegli tu',
      line: 'La sua parte è sigillata: tocca a te.',
    });
    expect(playRow({ ...giochi, partite: [partita('casa', 'GUESS', true)] }, 'Marco').title).toBe(
      'Marco ti aspetta in Casa dei sogni',
    );
  });

  it('a game I began, or one to discover', () => {
    expect(playRow({ ...giochi, partite: [partita('scegli', 'PLAY')] }, 'Marco')).toMatchObject({
      title: 'Scegli tu, una partita aperta',
      line: 'Tocca a te, quando vuoi.',
    });
    expect(
      playRow({ ...giochi, partite: [partita('scegli', 'OPEN', true)] }, 'Marco'),
    ).toMatchObject({
      title: 'Scegli tu: ora si scopre',
      line: 'Le vostre due parti sono pronte.',
    });
  });

  it('else the challenge of the week, and before the server answers, the ten games', () => {
    const v = { ...giochi, partite: [partita('casa', 'WAIT')] };
    expect(playRow(v, 'Marco')).toMatchObject({
      title: 'Tre cene senza telefono',
      line: 'Sfida della settimana: 1\u00a0sera\u00a0su\u00a03 · la prima, martedì',
    });
    expect(playRow(undefined, 'Marco')).toMatchObject({
      title: 'Giochi per voi due',
      line: 'Due minuti, o una serata intera.',
    });
  });

  it('a game the app does not know is never announced', () => {
    const v = { ...giochi, partite: [partita('nuovo', 'PLAY', true)] };
    expect(playRow(v, 'Marco').title).toBe('Tre cene senza telefono');
  });
});

const project = (p: Partial<LifeProjectDTO>): LifeProjectDTO => ({
  id: 'p1',
  type: 'CASA',
  title: 'La nostra casa',
  targetLabel: null,
  firstStep: null,
  targetDate: null,
  goalCents: null,
  savedCents: 0,
  discuss: false,
  steps: [],
  ...p,
});

describe('buildRow: what we are building', () => {
  const today = '2026-12-26';

  it('the nearest date, then the next ones', () => {
    const state = {
      since: '2024-02-14',
      projects: [project({ targetDate: '2026-12-27' })],
      dates: [],
      partner: null,
    };
    expect(buildRow(state, today)).toMatchObject({
      label: 'Costruire',
      title: 'La nostra casa, domani',
      icon: { count: 'CASA' },
    });
    expect(buildRow(state, today).line).toMatch(/^Poi: Anniversario, tra 50 giorni/);
  });

  it('a date is there whole, or not at all', () => {
    const date = (id: string, title: string, monthDay: string) => ({
      id,
      title,
      monthDay,
      year: null,
    });
    const lineOf = (a: string, b: string) =>
      buildRow(
        {
          since: null,
          projects: [project({ targetDate: '2026-12-27' })],
          dates: [date('1', a, '06-21'), date('2', b, '06-30')],
          partner: null,
        },
        '2026-06-20',
      ).line;
    expect(lineOf('Palermo', 'Trasloco')).toBe(
      'Poi: Trasloco, tra 10 giorni · La nostra casa, tra 190 giorni',
    );
    expect(
      lineOf('Il primo viaggio insieme a Palermo', 'Il giorno in cui abbiamo preso Olivia'),
    ).toBe('Poi: Il giorno in cui abbiamo preso Olivia, tra 10 giorni');
  });

  it('without a date, the next step of a project', () => {
    const step = (id: string, title: string, done: boolean) => ({
      id,
      title,
      ownerId: null,
      dueLabel: null,
      done,
    });
    const state = {
      since: null,
      projects: [project({ steps: [step('1', 'Budget', true), step('2', 'Zona', false)] })],
      dates: [],
    };
    // A summer day: no holiday within a month.
    expect(buildRow(state, '2026-06-01')).toMatchObject({
      title: 'La nostra casa',
      line: 'Prossima tappa: Zona',
      icon: { count: 'CASA' },
    });
  });

  it('nothing yet: an invitation', () => {
    expect(buildRow({ since: null, projects: [], dates: [] }, '2026-06-01')).toMatchObject({
      title: 'I vostri progetti',
      line: 'Una casa, un viaggio, una data da segnare.',
      icon: null,
    });
    expect(buildRow(undefined, '2026-06-01').title).toBe('I vostri progetti');
  });
});
