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

  it('one question per couple per day', () => {
    expect(model('DailyQuestion')).toContain('@@unique([coupleId, day])');
  });

  it('user carries push token and lock preference', () => {
    const user = model('User');
    expect(user).toMatch(/firstName\s+String\?/);
    expect(user).toMatch(/pushToken\s+String\?/);
    expect(user).toMatch(/lockEnabled\s+Boolean\s+@default\(true\)/);
  });

  it('user carries notification, morning weather and shared-cycle settings', () => {
    const user = model('User');
    expect(user).toMatch(/notificationsEnabled\s+Boolean\s+@default\(true\)/);
    expect(user).toMatch(/morningMoodTime\s+String\?/);
    expect(user).toMatch(/cycleLastStart\s+String\?/);
    expect(user).toMatch(/cycleLength\s+Int\?/);
    expect(user).toMatch(/appleRefreshToken\s+String\?/);
  });

  it('couple carries its story, the ritual-time change and the closed state', () => {
    const couple = model('Couple');
    for (const f of ['since', 'city', 'ritualTimePrev', 'ritualTimeChangedDay', 'formerMemberId'])
      expect(couple).toMatch(new RegExp(`${f}\\s+String\\?`));
    expect(couple).toMatch(/closedAt\s+DateTime\?/);
  });

  it('a project has a date, a fund, a discuss flag and ordered steps', () => {
    const p = model('LifeProject');
    expect(p).toMatch(/targetDate\s+String\?/);
    expect(p).toMatch(/goalCents\s+Int\?/);
    expect(p).toMatch(/savedCents\s+Int\s+@default\(0\)/);
    expect(p).toMatch(/discuss\s+Boolean\s+@default\(false\)/);
    expect(p).toMatch(/steps\s+ProjectStep\[\]/);
  });

  it('steps disappear with their project', () => {
    const s = model('ProjectStep');
    expect(s).toMatch(/position\s+Int/);
    expect(s).toMatch(/ownerId\s+String\?/);
    expect(s).toMatch(/doneAt\s+DateTime\?/);
    expect(s).toContain('onDelete: Cascade');
    expect(s).toContain('@@index([projectId, position])');
  });

  it.each(['AdminAlert', 'DailyCounter', 'Heartbeat', 'Coupon', 'PremiumCode'])(
    'the administration keeps no couple and no person in %s',
    (name) => {
      expect(model(name)).not.toMatch(/coupleId|userId|email|firstName|@relation/);
    },
  );
});
