import { describe, expect, it } from 'vitest';
import { SendMark } from './invio';

const marks = () => {
  let n = 0;
  return new SendMark(() => `id-${++n}`);
};
const MIN = 60_000;

describe('SendMark', () => {
  it('sent again after a failure: the same mark, for as long as one keeps trying', () => {
    const m = marks();
    expect(m.of({ title: 'Lisbona' }, 0)).toBe('id-1');
    expect(m.of({ title: 'Lisbona' }, 8 * MIN)).toBe('id-1');
    expect(m.of({ title: 'Lisbona' }, 16 * MIN)).toBe('id-1');
  });

  it('it arrived: the same words again are a second one', () => {
    const m = marks();
    m.of({ add: 50 }, 0);
    m.arrived();
    expect(m.of({ add: 50 }, 1)).toBe('id-2');
  });

  it('something else, or much later: a new mark', () => {
    const m = marks();
    m.of({ add: 50, shown: 100 }, 0);
    // The fund opened again shows the 50 already counted: these are 50 more.
    expect(m.of({ add: 50, shown: 150 }, 1)).toBe('id-2');
    expect(m.of({ add: 50, shown: 150 }, 11 * MIN)).toBe('id-3');
  });
});
