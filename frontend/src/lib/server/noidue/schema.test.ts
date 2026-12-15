import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const schema = readFileSync(join(__dirname, '../../../../prisma/schema.prisma'), 'utf8');

function model(name: string): string {
  const m = schema.match(new RegExp(`model ${name} \\{([\\s\\S]*?)\\n\\}`));
  if (!m) throw new Error(`model ${name} missing`);
  return m[1]!;
}

describe('noidue schema', () => {
  it.each([
    'Couple',
    'CoupleMember',
    'LifeProject',
    'DailyQuestion',
    'Answer',
    'Mood',
    'DayRecord',
    'PushJob',
  ])('declares model %s', (name) => {
    expect(() => model(name)).not.toThrow();
  });

  it('one user belongs to at most one couple', () => {
    expect(model('CoupleMember')).toMatch(/userId\s+String\s+@unique/);
  });

  it('one answer per partner per day', () => {
    expect(model('Answer')).toContain('@@unique([coupleId, day, userId])');
  });

  it('never the same question twice for a couple', () => {
    expect(model('DailyQuestion')).toContain('@@unique([coupleId, questionId])');
    expect(model('DailyQuestion')).toContain('@@unique([coupleId, day])');
  });

  it('user carries push token and lock preference', () => {
    const user = model('User');
    expect(user).toMatch(/firstName\s+String\?/);
    expect(user).toMatch(/pushToken\s+String\?/);
    expect(user).toMatch(/lockEnabled\s+Boolean\s+@default\(true\)/);
  });
});
