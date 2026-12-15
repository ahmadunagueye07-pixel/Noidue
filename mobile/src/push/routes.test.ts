import { describe, expect, it } from 'vitest';
import { refreshesToday, routeForPush } from './routes';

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
  it('ignore les données inconnues', () => {
    expect(routeForPush({ kind: 'x' })).toBeNull();
    expect(routeForPush(null)).toBeNull();
    expect(routeForPush(undefined)).toBeNull();
  });
  it('recharge le jour sur réponse ou humeur du partenaire', () => {
    expect(refreshesToday({ kind: 'partner_answered' })).toBe(true);
    expect(refreshesToday({ kind: 'ti_penso' })).toBe(false);
  });
});
