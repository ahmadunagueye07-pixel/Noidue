import { describe, expect, it } from 'vitest';
import { pushPreview } from './push-preview';

describe('pushPreview', () => {
  it('names the partner once known', () => {
    expect(pushPreview(' Marco ')).toEqual({
      title: 'Marco ha risposto',
      body: 'La sua risposta è sigillata. Tocca a te.',
    });
  });
  it('without a name: the question of the evening', () => {
    const evening = {
      title: 'La domanda di stasera è qui',
      body: 'Una risposta a testa, in segreto. Poi si aprono insieme.',
    };
    expect(pushPreview(null)).toEqual(evening);
    expect(pushPreview('  ')).toEqual(evening);
  });
});
