import { describe, expect, it } from 'vitest';
import { archFor } from './arch';

describe('the arch of the welcome pages', () => {
  it('is drawn whole when there is room', () => {
    expect(archFor(400)).toEqual({ width: 232, height: 268 });
    expect(archFor(400, 204)).toEqual({ width: 177, height: 204 });
  });
  it('gives way to the buttons on a small phone', () => {
    expect(archFor(158)).toEqual({ width: 137, height: 158 });
  });
  it('never becomes a dot', () => {
    expect(archFor(20)).toEqual({ width: 104, height: 120 });
    expect(archFor(-90, 204)).toEqual({ width: 104, height: 120 });
  });
});
