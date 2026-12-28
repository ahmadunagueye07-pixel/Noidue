import { describe, expect, it } from 'vitest';
import { routeForPush, staleAfterPush } from './routes';

describe('routeForPush', () => {
  it('mène à Domanda pour le rituel, les réponses et les réactions', () => {
    for (const kind of [
      'ritual',
      'partner_answered',
      'answers_open',
      'reminder',
      'flame_risk',
      'partner_reacted',
    ])
      expect(routeForPush({ kind })).toBe('/(tabs)/domanda');
  });
  it('mène à Oggi pour humeur, Ti penso, flamme et parcours', () => {
    for (const kind of ['partner_mood', 'ti_penso', 'ritual_time', 'morning_mood', 'journey_step'])
      expect(routeForPush({ kind })).toBe('/(tabs)/oggi');
  });
  it('mène à Noi pour une tappa complétée et les photos du jour', () => {
    for (const kind of ['project_step', 'partner_photo', 'photo_saved'])
      expect(routeForPush({ kind })).toBe('/(tabs)/noi');
  });
  it('mène à Noi pour les rappels de la veille, et relit les dates', () => {
    for (const kind of [
      'anniversary_tomorrow',
      'birthday_tomorrow',
      'date_tomorrow',
      'valentine_tomorrow',
    ]) {
      expect(routeForPush({ kind })).toBe('/(tabs)/noi');
      expect(staleAfterPush({ kind })).toEqual(['couple']);
    }
  });
  it('mène à Giochi quand une partie attend, et relit la partie ouverte', () => {
    for (const kind of ['game_turn', 'game_ready']) {
      expect(routeForPush({ kind })).toBe('/(tabs)/giochi');
      expect(staleAfterPush({ kind })).toEqual(['giochi', 'partita']);
    }
  });
  it('mène à la phrase, et relit tout ce qui montre son ourlet', () => {
    for (const kind of ['sentence_turn', 'sentence_ready']) {
      expect(routeForPush({ kind })).toBe('/frase');
      expect(staleAfterPush({ kind })).toEqual(['today', 'hearts', 'heart']);
    }
  });
  it("l'espace qui change mène aux onglets, qui renvoient au bon écran", () => {
    expect(routeForPush({ kind: 'partner_joined' })).toBe('/(tabs)/oggi');
    expect(routeForPush({ kind: 'partner_left' })).toBe('/(tabs)/oggi');
    expect(routeForPush({ kind: 'space_closed' })).toBe('/(tabs)/oggi');
  });
  it('ignore les données inconnues', () => {
    expect(routeForPush({ kind: 'x' })).toBeNull();
    expect(routeForPush(null)).toBeNull();
    expect(routeForPush(undefined)).toBeNull();
  });
  it('recharge ce que la notification rend périmé', () => {
    expect(staleAfterPush({ kind: 'partner_answered' })).toEqual(['today']);
    expect(staleAfterPush({ kind: 'answers_open' })).toEqual(['today']);
    expect(staleAfterPush({ kind: 'partner_joined' })).toEqual(['couple', 'today']);
    expect(staleAfterPush({ kind: 'partner_mood' })).toEqual(['today']);
    expect(staleAfterPush({ kind: 'project_step' })).toEqual(['couple']);
    expect(staleAfterPush({ kind: 'ritual_time' })).toEqual(['couple', 'today']);
    expect(staleAfterPush({ kind: 'partner_left' })).toEqual(['couple', 'today']);
    expect(staleAfterPush({ kind: 'space_closed' })).toEqual(['couple', 'today']);
    expect(staleAfterPush({ kind: 'journey_step' })).toEqual(['today']);
    expect(staleAfterPush({ kind: 'partner_reacted' })).toEqual(['today', 'archive']);
    expect(staleAfterPush({ kind: 'partner_photo' })).toEqual(['memories']);
    expect(staleAfterPush({ kind: 'photo_saved' })).toEqual(['memories', 'album']);
    expect(staleAfterPush({ kind: 'ti_penso' })).toEqual(['today']);
    expect(staleAfterPush(null)).toEqual([]);
  });
});

describe('every kind the server sends', () => {
  // Same list as PushKind in frontend/src/lib/server/noidue/push.ts.
  const SERVER_KINDS = [
    'ritual',
    'partner_answered',
    'answers_open',
    'reminder',
    'flame_risk',
    'partner_mood',
    'ti_penso',
    'project_step',
    'ritual_time',
    'morning_mood',
    'partner_joined',
    'partner_left',
    'space_closed',
    'journey_step',
    'partner_reacted',
    'partner_photo',
    'photo_saved',
    'anniversary_tomorrow',
    'birthday_tomorrow',
    'date_tomorrow',
    'valentine_tomorrow',
    'game_turn',
    'game_ready',
    'sentence_turn',
    'sentence_ready',
  ];
  it('opens a screen', () => {
    for (const kind of SERVER_KINDS) expect(routeForPush({ kind }), kind).not.toBeNull();
  });
});
