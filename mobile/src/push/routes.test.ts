import { describe, expect, it } from 'vitest';
import { routeForPush, staleAfterPush } from './routes';

describe('routeForPush', () => {
  it('mène à Domanda pour le rituel et les réponses', () => {
    for (const kind of ['ritual', 'partner_answered', 'reminder', 'flame_risk'])
      expect(routeForPush({ kind })).toBe('/(tabs)/domanda');
  });
  it('mène à Oggi pour humeur, Ti penso et flamme', () => {
    for (const kind of ['partner_mood', 'ti_penso', 'ritual_time', 'morning_mood'])
      expect(routeForPush({ kind })).toBe('/(tabs)/oggi');
  });
  it('mène à Noi pour une tappa complétée', () => {
    expect(routeForPush({ kind: 'project_step' })).toBe('/(tabs)/noi');
  });
  it("l'espace qui change mène aux onglets, qui renvoient au bon écran", () => {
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
    expect(staleAfterPush({ kind: 'partner_mood' })).toEqual(['today']);
    expect(staleAfterPush({ kind: 'project_step' })).toEqual(['couple']);
    expect(staleAfterPush({ kind: 'ritual_time' })).toEqual(['couple', 'today']);
    expect(staleAfterPush({ kind: 'partner_left' })).toEqual(['couple', 'today']);
    expect(staleAfterPush({ kind: 'space_closed' })).toEqual(['couple', 'today']);
    expect(staleAfterPush({ kind: 'ti_penso' })).toEqual([]);
    expect(staleAfterPush(null)).toEqual([]);
  });
});
