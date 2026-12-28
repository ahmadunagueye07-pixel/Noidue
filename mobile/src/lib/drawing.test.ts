import { describe, expect, it } from 'vitest';
import { addPoint, isFull, SHEET, strokePath, toSheet } from './drawing';

describe('a drawing made with a finger', () => {
  it('pixels become a square of 1000, never outside it', () => {
    expect(toSheet(0, 335)).toBe(0);
    expect(toSheet(167.5, 335)).toBe(500);
    expect(toSheet(335, 335)).toBe(1000);
    expect(toSheet(-20, 335)).toBe(0);
    expect(toSheet(400, 335)).toBe(1000);
  });

  it('keeps a point only when the finger has really moved', () => {
    const dot = addPoint([], 500, 500);
    expect(dot).toEqual([500, 500]);
    expect(addPoint(dot, 502, 501)).toBe(dot);
    expect(addPoint(dot, 510, 500)).toEqual([500, 500, 510, 500]);
  });

  it('knows when the sheet is full, before the server refuses it', () => {
    expect(isFull([])).toBe(false);
    expect(isFull(Array(SHEET.strokes).fill([1, 1]))).toBe(true);
    expect(isFull([Array(SHEET.numbers).fill(1)])).toBe(true);
    expect(isFull([Array(SHEET.numbers - 2).fill(1)])).toBe(false);
  });

  it('a touch is a dot; a line is smooth from its first point to its last', () => {
    expect(strokePath([500, 500])).toBe('M500 500L500.1 500');
    expect(strokePath([0, 0, 100, 0])).toBe('M0 0L100 0');
    expect(strokePath([0, 0, 100, 0, 100, 100])).toBe('M0 0Q100 0 100 50L100 100');
    expect(strokePath([0, 0, 100, 0, 100, 100, 0, 100])).toBe(
      'M0 0Q100 0 100 50Q100 100 50 100L0 100',
    );
    expect(strokePath([])).toBe('');
  });
});
