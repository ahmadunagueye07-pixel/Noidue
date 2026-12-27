import { describe, expect, it } from 'vitest';
import { KINDS, type AlertDetail, type AlertKind } from './alerts';
import {
  alertHint,
  alertTitle,
  alertWhere,
  serviceName,
  severityName,
  type Lang,
} from './alert-texts';

const DETAILS: Record<AlertKind, AlertDetail[]> = {
  database: [{}],
  unavailable: [{ route: 'GET /api/couple/today', code: 'BUSY' }, {}],
  media: [
    { route: 'POST /api/couple/memories', code: 'STORAGE_UNAVAILABLE' },
    { route: 'POST /api/couple/memories', code: 'STORAGE_NOT_CONFIGURED' },
  ],
  provider: [{ provider: 'google' }, { provider: 'apple' }],
  clock: [{ job: 'evening' }, { job: 'push' }],
  error: [{ route: 'POST /api/couple/answers', error: 'TypeError' }, {}],
  push: [{ code: 'InvalidCredentials' }, { code: 'HTTP_502' }, { code: 'NO_TICKET' }],
  lost: [{}],
  crash: [{ platform: 'android', app: '1.0.0', error: 'TypeError' }, { platform: 'ios' }, {}],
  late: [{ minutes: 11 }],
};
const LANGS: Lang[] = ['fr', 'it'];
const all = (Object.keys(KINDS) as AlertKind[]).flatMap((kind) =>
  DETAILS[kind].map((detail) => ({ kind, detail })),
);

describe('the words of an alert', () => {
  it('every breakdown has a title and a lead, in both languages', () => {
    for (const lang of LANGS)
      for (const a of all) {
        const words = [alertTitle(a, lang), alertHint(a, lang)];
        for (const w of words) {
          expect(w, `${a.kind} ${lang}`).toMatch(/\S{3}/);
          expect(w).not.toMatch(/\b(undefined|null|NaN)\b|[{}!]/);
        }
        expect(words[0]!.length, words[0]).toBeLessThanOrEqual(60);
      }
  });

  it('the two languages never say the same thing word for word', () => {
    for (const a of all) {
      expect(alertTitle(a, 'fr')).not.toBe(alertTitle(a, 'it'));
      expect(alertHint(a, 'fr')).not.toBe(alertHint(a, 'it'));
    }
  });

  it('names Google and Apple, Android and iPhone', () => {
    const t = (kind: AlertKind, detail: AlertDetail) => alertTitle({ kind, detail }, 'fr');
    expect(t('provider', { provider: 'google' })).toBe('Connexion avec Google indisponible');
    expect(t('provider', { provider: 'apple' })).toBe('Connexion avec Apple indisponible');
    expect(t('crash', { platform: 'android' })).toContain('Android');
    expect(t('crash', { platform: 'ios' })).toContain('iPhone');
  });

  it('a crash: the app closed, or one of its screens broke; the words fit both', () => {
    const crash = (platform?: 'android' | 'ios') => ({
      kind: 'crash' as const,
      detail: platform ? { platform } : {},
    });
    expect(alertTitle(crash('android'), 'fr')).toBe("L'app s'est arrêtée d'un coup sur Android");
    expect(alertTitle(crash('ios'), 'it')).toBe("L'app si è fermata di colpo su iPhone");
    expect(LANGS.map((lang) => alertTitle(crash(), lang))).toEqual([
      "L'app s'est arrêtée d'un coup",
      "L'app si è fermata di colpo",
    ]);
  });

  it('says where, briefly', () => {
    const w = (kind: AlertKind, detail: AlertDetail, lang: Lang = 'fr') =>
      alertWhere({ kind, detail }, lang);
    expect(w('error', { route: 'POST /api/couple/answers', error: 'TypeError' })).toBe(
      'POST /api/couple/answers · TypeError',
    );
    expect(w('crash', { platform: 'ios', app: '1.0.3', error: 'RangeError' })).toBe(
      'v1.0.3 · RangeError',
    );
    expect(w('late', { minutes: 11 })).toBe("jusqu'à 11 min de retard");
    expect(w('late', { minutes: 11 }, 'it')).toBe('fino a 11 min di ritardo');
    expect(w('database', {})).toBe('');
    expect(w('clock', { job: 'evening' })).toBe('');
  });

  it('services and levels', () => {
    expect(serviceName('MEDIA', 'fr')).toBe('Stockage des médias');
    expect(serviceName('LOGIN', 'it')).toBe('Accesso Apple e Google');
    expect(severityName('CRIT', 'fr')).toBe('Critique');
    expect(severityName('WARN', 'it')).toBe('Attenzione');
  });
});
