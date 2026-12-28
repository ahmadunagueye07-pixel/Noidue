import { expect, it } from 'vitest';
import { databaseDown } from './db-errors';

const err = (over: object) => Object.assign(new Error('x'), over);

it('databaseDown: it does not answer, or has no room left; anything else is a bug of ours', () => {
  expect(databaseDown(err({ name: 'PrismaClientInitializationError' }))).toBe(true);
  for (const code of ['P1001', 'P1002', 'P1008', 'P1017', 'P2024'])
    expect(databaseDown(err({ code }))).toBe(true);
  for (const code of ['P2002', 'P2025', 'P2010', 'ECONNRESET', 42])
    expect(databaseDown(err({ code }))).toBe(false);
  expect(databaseDown(err({}))).toBe(false);
  expect(databaseDown('P1001')).toBe(false);
  expect(databaseDown(null)).toBe(false);
});
