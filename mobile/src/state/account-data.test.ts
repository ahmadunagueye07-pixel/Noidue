import { describe, expect, it } from 'vitest';
import { accountChanged, wipeAccountData, wipeSpaceData } from './account-data';

describe('accountChanged', () => {
  it('la même personne qui se reconnecte garde ses réponses en attente', () => {
    expect(accountChanged('giulia', 'giulia')).toBe(false);
  });
  it('une autre personne sur le même téléphone : on efface', () => {
    expect(accountChanged('giulia', 'marco')).toBe(true);
  });
  it('premier compte sur ce téléphone : rien à effacer', () => {
    expect(accountChanged(null, 'marco')).toBe(false);
    expect(accountChanged(undefined, 'marco')).toBe(false);
  });
});

describe('wipeAccountData', () => {
  it('vide la file hors ligne, les brouillons et les réglages du compte', async () => {
    const removed: string[] = [];
    let cleared = false;
    await wipeAccountData(
      {
        remove: async (k) => void removed.push(k),
        removePrefix: async (p) => void removed.push(`${p}*`),
      },
      { clear: async () => void (cleared = true) },
    );
    expect(cleared).toBe(true);
    expect(removed.sort()).toEqual(
      [
        'draft:*',
        'queued:*',
        'gioco:*',
        'last:*',
        'letta',
        'cuore',
        'fili',
        'cuoreVisto',
        'fraseLetta',
        'lostAnswer',
        'me',
        'onboardingDone',
        'lockEnabled',
        'cycle',
        'partnerName',
        'inviteSent',
      ].sort(),
    );
  });

  it('leaving a space keeps the account, nothing of the old space', async () => {
    const removed: string[] = [];
    let cleared = false;
    await wipeSpaceData(
      {
        remove: async (k) => void removed.push(k),
        removePrefix: async (p) => void removed.push(`${p}*`),
      },
      { clear: async () => void (cleared = true) },
    );
    expect(cleared).toBe(true);
    expect(removed.sort()).toEqual(
      [
        'draft:*',
        'queued:*',
        'gioco:*',
        'last:*',
        'letta',
        'cuore',
        'fili',
        'cuoreVisto',
        'fraseLetta',
        'lostAnswer',
        'partnerName',
        'inviteSent',
      ].sort(),
    );
  });
});
