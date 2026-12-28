import { expect, it } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { leaveCouple } from './account';
import { createCouple, invitePreview, joinCouple } from './couple';

const at = (day: string) => new Date(`${day}T10:00:00+01:00`);

describeDb('invite preview', () => {
  it('an open invite shows the first name and nothing else', async () => {
    const g = await makeUser('Giulia');
    const c = await createCouple(g, at('2026-12-12'));
    const p = await invitePreview(c.inviteCode, at('2026-12-12'));
    expect(p).toEqual({ inviter: 'Giulia', status: 'OPEN' });
    expect(await invitePreview(c.inviteDisplay.toLowerCase(), at('2026-12-12'))).toEqual(p);
    expect(
      await invitePreview(`https://noidue.app/invito/${c.inviteCode}`, at('2026-12-12')),
    ).toEqual(p);
  });

  it('expired after 7 days; full once joined; a closed space looks full', async () => {
    const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
    const c = await createCouple(g, at('2026-12-12'));
    expect(await invitePreview(c.inviteCode, at('2026-12-20'))).toEqual({
      inviter: 'Giulia',
      status: 'EXPIRED',
    });
    await testDb.couple.update({
      where: { id: c.id },
      data: { inviteExpiresAt: at('2027-01-01') },
    });
    await joinCouple(m, c.inviteCode, at('2026-12-13'));
    expect(await invitePreview(c.inviteCode, at('2026-12-13'))).toEqual({
      inviter: null,
      status: 'FULL',
    });
    await leaveCouple(m, at('2026-12-14'));
    expect(await invitePreview(c.inviteCode, at('2026-12-14'))).toEqual({
      inviter: null,
      status: 'FULL',
    });
  });

  it('an unknown or malformed code is null', async () => {
    expect(await invitePreview('ZZ999Z')).toBeNull();
    expect(await invitePreview('../../etc')).toBeNull();
    expect(await invitePreview('')).toBeNull();
  });
});
