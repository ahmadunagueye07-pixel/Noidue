import { describe, expect, it } from 'vitest';
import { shouldAskReview } from './review';

describe('shouldAskReview', () => {
  it('after a week of flame, once the two answers are open', () => {
    expect(shouldAskReview({ revealed: true, flameDays: 7, asked: false })).toBe(true);
    expect(shouldAskReview({ revealed: true, flameDays: 30, asked: false })).toBe(true);
  });
  it('never twice, never before', () => {
    expect(shouldAskReview({ revealed: true, flameDays: 7, asked: true })).toBe(false);
    expect(shouldAskReview({ revealed: true, flameDays: 6, asked: false })).toBe(false);
    expect(shouldAskReview({ revealed: false, flameDays: 7, asked: false })).toBe(false);
  });
});
