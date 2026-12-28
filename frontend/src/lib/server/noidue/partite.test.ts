import { expect, it } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { exportData } from './account';
import { createCouple, joinCouple } from './couple';
import { buildGiochi } from './games';
import { choosePartita, getPartita, playPartita, seePartita, startPartita } from './partite';
import { buildToday, sealAnswer } from './ritual';
import type { PartitaDTO } from './types';

// Rome is UTC+1 in December. 14 Dec 2026 is a Monday.
const at = (day: string, time = '19:47') => new Date(`${day}T${time}:00Z`);
const MON = at('2026-12-14');
const DAY_MS = 86_400_000;

async function couple(names = ['Giulia', 'Marco']): Promise<{ g: string; m: string; id: string }> {
  const [g, m] = [await makeUser(names[0]!), await makeUser(names[1]!)];
  const c = await createCouple(g, MON);
  await joinCouple(m, c.inviteCode, MON);
  await testDb.pushJob.deleteMany(); // « è con te »: not what these tests count
  return { g, m, id: c.id };
}

const trial = (id: string, until = new Date(MON.getTime() + 7 * DAY_MS)) =>
  testDb.couple.update({ where: { id }, data: { trialEndsAt: until } });
const pushes = () =>
  testDb.pushJob.findMany({
    orderBy: { dedupeKey: 'asc' },
    select: { userId: true, kind: true, title: true, body: true, data: true },
  });
const all = (p: PartitaDTO, choice: number) => p.rounds.map(() => choice);

describeDb('a game for two', () => {
  it('both pressing « Iniziamo » land in the same game', async () => {
    const { g, m } = await couple();
    const [a, b] = await Promise.all([
      startPartita(g, 'scegli', {}, MON),
      startPartita(m, 'scegli', {}, MON),
    ]);
    expect(a.id).toBe(b.id);
    expect(a).toMatchObject({ gameId: 'scegli', kind: 'choices', state: 'PLAY', finished: false });
    expect(a.rounds).toHaveLength(10);
    expect(a.rounds.every((r) => r.opts?.length === 2)).toBe(true);
  });

  it('GOLDEN RULE: nothing of my part shows until my partner has sealed theirs', async () => {
    const { g, m } = await couple();
    const p = await startPartita(g, 'complimento', {}, MON);
    const mine = await playPartita(g, p.id, { texts: ['  Il tuo coraggio.  '] }, MON);
    expect(mine).toMatchObject({
      state: 'WAIT',
      mine: { texts: ['Il tuo coraggio.'] },
      partnerSealed: false,
      partner: null,
      finished: false,
    });
    // That it is sealed is said; what it says is not.
    const seen = await getPartita(m, p.id);
    expect(seen).toMatchObject({ state: 'PLAY', mine: null, partnerSealed: true, partner: null });
    expect(JSON.stringify(seen)).not.toContain('coraggio');
    const open = await playPartita(m, p.id, { texts: ['La tua risata.'] }, MON);
    expect(open).toMatchObject({
      state: 'OPEN',
      finished: true,
      mine: { texts: ['La tua risata.'] },
      partner: { texts: ['Il tuo coraggio.'] },
    });
    expect((await getPartita(g, p.id)).partner).toEqual({ texts: ['La tua risata.'] });
  });

  it('sent twice (a slow network): the first part stays, nobody is told twice', async () => {
    const { g, m } = await couple();
    const p = await startPartita(g, 'scegli', {}, MON);
    await playPartita(g, p.id, { choices: all(p, 0) }, MON);
    const again = await playPartita(g, p.id, { choices: all(p, 1) }, MON);
    expect(again.mine).toEqual({ choices: all(p, 0) });
    expect(await pushes()).toHaveLength(1);
    await playPartita(m, p.id, { choices: all(p, 1) }, MON);
    await playPartita(m, p.id, { choices: all(p, 0) }, MON);
    expect((await getPartita(g, p.id)).partner).toEqual({ choices: all(p, 1) });
    expect(await pushes()).toHaveLength(2);
  });

  it('« tocca a te », then « ora si scopre », each to the right person', async () => {
    const { g, m } = await couple();
    const p = await startPartita(g, 'parole', {}, MON);
    await playPartita(g, p.id, { texts: ['mare', 'casa', 'ridere'] }, MON);
    expect(await pushes()).toEqual([
      {
        userId: m,
        kind: 'game_turn',
        title: 'Giulia ti aspetta per giocare',
        body: 'Parole dolci. La sua parte è sigillata: ora tocca a te.',
        data: { kind: 'game_turn', screen: 'giochi' },
      },
    ]);
    await playPartita(m, p.id, { texts: ['luce', 'forza', 'pane'] }, MON);
    const ready = (await pushes()).filter((x) => x.kind === 'game_ready');
    expect(ready).toEqual([
      {
        userId: g,
        kind: 'game_ready',
        title: 'Marco ha giocato: ora si scopre',
        body: 'Parole dolci. Le vostre due parti sono pronte: apritele insieme.',
        data: { kind: 'game_ready', screen: 'giochi' },
      },
    ]);
  });

  it('a part that is not what the game asks for is refused', async () => {
    const { g, id } = await couple();
    await trial(id);
    const refused = async (gameId: string, input: object) => {
      const p = await startPartita(g, gameId, {}, MON);
      await expect(playPartita(g, p.id, input, MON), JSON.stringify(input)).rejects.toMatchObject({
        code: 'INVALID_INPUT',
      });
      expect((await getPartita(g, p.id)).state).toBe('PLAY');
    };
    await refused('scegli', { choices: [0, 1] });
    await refused('scegli', { choices: Array(10).fill(2) });
    await refused('scegli', { texts: ['a'] });
    await refused('quanto', { choices: Array(10).fill(4) });
    await refused('complimento', { texts: ['   '] });
    await refused('complimento', { texts: ['a'.repeat(501)] });
    await refused('parole', { texts: ['uno', 'due'] });
    await refused('parole', { texts: ['uno', 'due', 'a'.repeat(25)] });
    await refused('verita', { texts: ['uno', 'due', 'tre'] });
    await refused('verita', { texts: ['uno', 'due', 'tre'], lie: 3 });
    await refused('desideri', { texts: ['uno', '', 'tre'] });
    await refused('disegna', { drawing: [] });
    await refused('disegna', { drawing: [[1, 2, 3]] });
    await refused('disegna', { drawing: [[0, 1001]] });
    await refused('disegna', { drawing: Array(301).fill([1, 1]) });
  });

  it('Quanto mi conosci: five questions about each, asked from where I stand', async () => {
    const { g, m } = await couple();
    const a = await startPartita(g, 'quanto', {}, MON);
    const b = await getPartita(m, a.id);
    expect(a.rounds.filter((r) => r.about === 'ME')).toHaveLength(5);
    a.rounds.forEach((r, i) => {
      const other = b.rounds[i]!;
      expect(other.about).toBe(r.about === 'ME' ? 'PARTNER' : 'ME');
      expect(r.opts).toEqual(other.opts);
      expect(r.about === 'ME' ? other.text : r.text).toMatch(r.about === 'ME' ? /Giulia/ : /Marco/);
      expect(JSON.stringify([r, other])).not.toContain('{nome}');
    });
  });

  it('a drawing comes back as it was made', async () => {
    const { g, m } = await couple();
    const p = await startPartita(g, 'disegna', {}, MON);
    const line = [
      [0, 0, 500, 500, 1000, 1000],
      [10, 990],
    ];
    await playPartita(g, p.id, { drawing: line }, MON);
    await playPartita(m, p.id, { drawing: [[1, 2]] }, MON);
    expect((await getPartita(m, p.id)).partner).toEqual({ drawing: line });
  });

  it('Due verità e una bugia: the lie stays hidden until I have guessed', async () => {
    const { g, m } = await couple();
    const p = await startPartita(g, 'verita', {}, MON);
    await playPartita(g, p.id, { texts: ['so volare', 'ho un gatto', 'amo il mare'], lie: 0 }, MON);
    await expect(choosePartita(m, p.id, 0, MON)).rejects.toMatchObject({ code: 'OUT_OF_ORDER' });
    const guess = await playPartita(m, p.id, { texts: ['x1', 'x2', 'x3'], lie: 2 }, MON);
    expect(guess).toMatchObject({
      state: 'GUESS',
      finished: false,
      partner: { texts: ['so volare', 'ho un gatto', 'amo il mare'] },
      second: { mine: null, partner: null, lies: { mine: 2, partner: null } },
    });
    // The one who sealed first is told it is their turn to guess.
    expect((await pushes()).map((x) => [x.userId, x.kind])).toEqual(
      expect.arrayContaining([
        [m, 'game_turn'],
        [g, 'game_turn'],
      ]),
    );
    const marco = await choosePartita(m, p.id, 1, MON);
    expect(marco).toMatchObject({
      state: 'OPEN',
      finished: false,
      second: { mine: 1, partner: null, lies: { mine: 2, partner: 0 } },
    });
    // Giulia has not guessed: she learns nothing, neither the lie nor Marco's guess.
    expect((await getPartita(g, p.id)).second).toEqual({
      mine: null,
      partner: null,
      lies: { mine: 0, partner: null },
    });
    const giulia = await choosePartita(g, p.id, 2, MON);
    expect(giulia).toMatchObject({
      state: 'OPEN',
      finished: true,
      second: { mine: 2, partner: 1, lies: { mine: 0, partner: 2 } },
    });
    // Choosing again changes nothing.
    expect((await choosePartita(g, p.id, 0, MON)).second!.mine).toBe(2);
    expect((await pushes()).filter((x) => x.kind === 'game_ready').map((x) => x.userId)).toEqual([
      m,
    ]);
  });

  it('a game with one step has no second one', async () => {
    const { g } = await couple();
    const p = await startPartita(g, 'scegli', {}, MON);
    await expect(choosePartita(g, p.id, 0, MON)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('Torridi: Premium to begin, and never named on a locked screen', async () => {
    const { g, m, id } = await couple();
    await expect(startPartita(g, 'desideri', {}, MON)).rejects.toMatchObject({
      code: 'PREMIUM_REQUIRED',
    });
    await trial(id);
    const p = await startPartita(g, 'desideri', {}, MON);
    await playPartita(g, p.id, { texts: ['uno', 'due', 'tre'] }, MON);
    // The trial ends in between: a game under way is played to the end.
    await trial(id, new Date(MON.getTime() - 1));
    await playPartita(m, p.id, { texts: ['a', 'b', 'c'] }, MON);
    await choosePartita(m, p.id, 1, MON);
    const end = await choosePartita(g, p.id, 0, MON);
    expect(end).toMatchObject({ finished: true, second: { mine: 0, partner: 1 } });
    expect(end.second).not.toHaveProperty('lies');
    for (const x of await pushes()) expect(`${x.title} ${x.body}`).not.toMatch(/desider/i);
  });

  it("another couple's game does not exist for me", async () => {
    const a = await couple();
    const b = await couple(['Sara', 'Luca']);
    const p = await startPartita(a.g, 'scegli', {}, MON);
    for (const attempt of [
      () => getPartita(b.g, p.id),
      () => playPartita(b.g, p.id, { choices: all(p, 0) }, MON),
      () => choosePartita(b.g, p.id, 0, MON),
      () => startPartita(b.g, 'nope', {}, MON),
      () => startPartita(b.g, 'constructor', {}, MON),
    ])
      await expect(attempt()).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await seePartita(b.g, p.id);
    const kept = await testDb.gameSession.findUniqueOrThrow({ where: { id: p.id } });
    expect(kept.seenBy).toEqual([]);
  });

  it('five games of Scegli tu, and no pair twice', async () => {
    const { g, m } = await couple();
    const seen = new Set<string>();
    for (let i = 0; i < 5; i++) {
      const p = await startPartita(g, 'scegli', {}, MON);
      for (const r of p.rounds) seen.add(r.opts!.join('|'));
      await playPartita(g, p.id, { choices: all(p, 0) }, MON);
      await playPartita(m, p.id, { choices: all(p, 0) }, MON);
    }
    expect(seen.size).toBe(50);
  });
});

describeDb('what Giochi shows', () => {
  it('what waits for me comes first, and leaves once I have looked', async () => {
    const { g, m } = await couple();
    const a = await startPartita(g, 'scegli', {}, MON);
    await playPartita(g, a.id, { choices: all(a, 0) }, MON);
    const b = await startPartita(m, 'parole', {}, at('2026-12-14', '20:00'));
    expect((await buildGiochi(g, MON)).partite).toEqual([
      { id: b.id, gameId: 'parole', state: 'PLAY', partnerSealed: false },
      { id: a.id, gameId: 'scegli', state: 'WAIT', partnerSealed: false },
    ]);
    expect((await buildGiochi(m, MON)).partite).toContainEqual({
      id: a.id,
      gameId: 'scegli',
      state: 'PLAY',
      partnerSealed: true,
    });
    // Not over yet: nothing « played today », still the first game.
    expect(await buildGiochi(g, MON)).toMatchObject({ playedToday: [], firstTime: true });
    await playPartita(m, a.id, { choices: all(a, 1) }, MON);
    const v = await buildGiochi(g, MON);
    expect(v.partite.find((x) => x.id === a.id)!.state).toBe('OPEN');
    expect(v).toMatchObject({ playedToday: ['scegli'], firstTime: false });
    expect(v.ultime).toEqual({ scegli: { id: a.id, day: '2026-12-14' } });
    await seePartita(g, a.id);
    await seePartita(g, a.id);
    expect((await buildGiochi(g, MON)).partite.map((x) => x.id)).toEqual([b.id]);
    expect((await buildGiochi(m, MON)).partite.map((x) => x.id)).toContain(a.id);
    const kept = await testDb.gameSession.findUniqueOrThrow({ where: { id: a.id } });
    expect(kept.seenBy).toEqual([g]);
  });

  it('two steps: after my guess, I wait for my partner', async () => {
    const { g, m } = await couple();
    const p = await startPartita(g, 'verita', {}, MON);
    await playPartita(g, p.id, { texts: ['a', 'b', 'c'], lie: 0 }, MON);
    await playPartita(m, p.id, { texts: ['d', 'e', 'f'], lie: 1 }, MON);
    expect((await buildGiochi(g, MON)).partite[0]!.state).toBe('GUESS');
    await choosePartita(g, p.id, 1, MON);
    expect((await buildGiochi(g, MON)).partite[0]!.state).toBe('WAIT');
    // Not finished: looking at it does not make it disappear.
    await seePartita(g, p.id);
    expect((await buildGiochi(g, MON)).partite).toHaveLength(1);
  });

  it('a game left aside for two weeks makes room for a new one, and can still be ended', async () => {
    const { g, m } = await couple();
    const old = await startPartita(g, 'scegli', {}, MON);
    await playPartita(g, old.id, { choices: all(old, 0) }, MON);
    const later = at('2026-12-29');
    expect((await buildGiochi(m, later)).partite).toEqual([]);
    expect((await startPartita(m, 'scegli', {}, later)).id).not.toBe(old.id);
    const end = await playPartita(m, old.id, { choices: all(old, 0) }, later);
    expect(end.finished).toBe(true);
  });

  it('games from before today are kept, but no longer shown', async () => {
    const { g, id } = await couple();
    const s = await testDb.gameSession.create({
      data: { coupleId: id, gameId: 'casa', startedAt: MON },
    });
    await testDb.gamePick.create({
      data: { sessionId: s.id, userId: g, round: 0, choice: 1 },
    });
    // Same with a card this server does not know (a newer one wrote it).
    const x = await testDb.gameSession.create({
      data: { coupleId: id, gameId: 'scegli', startedAt: MON, deck: { items: ['s999'] } },
    });
    expect((await buildGiochi(g, MON)).partite).toEqual([]);
    for (const old of [s.id, x.id])
      await expect(getPartita(g, old)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const casa = await startPartita(g, 'casa', {}, MON);
    expect(casa.id).not.toBe(s.id);
    expect(casa.rounds).toHaveLength(5);
    expect(casa.rounds.every((r) => r.title && r.short && r.opts?.length === 3)).toBe(true);
    expect(await testDb.gamePick.count({ where: { sessionId: s.id } })).toBe(1);
  });
});

describeDb('cards, on one phone for two', () => {
  it('five cards; the same ones on both phones that evening, others when asked', async () => {
    const { g, m } = await couple();
    const p = await startPartita(g, 'ricordi', {}, MON);
    expect(p).toMatchObject({ kind: 'cards', state: 'OPEN', finished: true });
    expect(p.rounds).toHaveLength(5);
    expect((await startPartita(m, 'ricordi', {}, at('2026-12-14', '20:30'))).id).toBe(p.id);
    const next = await startPartita(m, 'ricordi', { again: true }, at('2026-12-14', '20:31'));
    expect(next.id).not.toBe(p.id);
    const texts = new Set([...p.rounds, ...next.rounds].map((r) => r.text));
    expect(texts.size).toBe(10);
    const v = await buildGiochi(g, MON);
    expect(v).toMatchObject({ playedToday: ['ricordi'], partite: [], ultime: {} });
    expect((await startPartita(g, 'ricordi', {}, at('2026-12-15'))).id).not.toBe(next.id);
  });

  it('a past evening opens the game: only one both had answered', async () => {
    const { g, m } = await couple();
    const d1 = at('2026-12-14');
    await buildToday(g, d1);
    await sealAnswer(
      g,
      { day: '2026-12-14', text: 'solo Giulia', clientId: crypto.randomUUID() },
      d1,
    );
    const d2 = at('2026-12-15');
    await buildToday(g, d2);
    await sealAnswer(g, { day: '2026-12-15', text: 'G2', clientId: crypto.randomUUID() }, d2);
    await sealAnswer(m, { day: '2026-12-15', text: 'M2', clientId: crypto.randomUUID() }, d2);
    // Tonight is not a memory yet.
    expect((await startPartita(g, 'ricordi', {}, d2)).rounds[0]).not.toHaveProperty('quotes');
    const p = await startPartita(m, 'ricordi', {}, at('2026-12-16'));
    expect(p.rounds).toHaveLength(5);
    expect(p.rounds[0]).toMatchObject({ quotes: { mine: 'M2', partner: 'G2' } });
    expect(p.rounds[0]!.title).toMatch(/^N° 2 · /);
    expect(JSON.stringify(p)).not.toContain('solo Giulia');
    expect((await getPartita(g, p.id)).rounds[0]).toMatchObject({
      quotes: { mine: 'G2', partner: 'M2' },
    });
  });
});

describeDb('« Scarica i vostri ricordi »', () => {
  it('my games, and my partner’s part only once both were open', async () => {
    const { g, m } = await couple();
    const a = await startPartita(g, 'complimento', {}, MON);
    await playPartita(g, a.id, { texts: ['Il tuo coraggio.'] }, MON);
    expect(JSON.stringify((await exportData(m, MON)).games)).toBe('[]');
    expect((await exportData(g, MON)).games).toEqual([
      {
        name: 'Il complimento',
        day: '2026-12-14',
        rounds: [{ text: a.rounds[0]!.text, mine: 'Il tuo coraggio.' }],
      },
    ]);
    await playPartita(m, a.id, { texts: ['La tua risata.'] }, MON);
    expect((await exportData(g, MON)).games![0]!.rounds[0]!.partner).toBe('La tua risata.');

    const v = await startPartita(g, 'verita', {}, MON);
    await playPartita(g, v.id, { texts: ['a1', 'a2', 'a3'], lie: 0 }, MON);
    await playPartita(m, v.id, { texts: ['b1', 'b2', 'b3'], lie: 1 }, MON);
    const before = (await exportData(g, MON)).games!.find((x) => x.name.startsWith('Due'))!;
    expect(before.rounds).toEqual([
      { text: v.rounds[0]!.text, mine: 'a1 (bugia) · a2 · a3', partner: 'b1 · b2 · b3' },
    ]);
    await choosePartita(g, v.id, 0, MON);
    const after = (await exportData(g, MON)).games!.find((x) => x.name.startsWith('Due'))!;
    expect(after.rounds[0]!.partner).toBe('b1 · b2 (bugia) · b3');

    const d = await startPartita(g, 'disegna', {}, MON);
    await playPartita(g, d.id, { drawing: [[0, 0, 10, 20]] }, MON);
    const drawing = (await exportData(g, MON)).games!.find((x) => x.name.startsWith('Disegna'))!;
    expect(drawing.rounds[0]!.mine).toContain('<svg');
    expect(drawing.rounds[0]!.mine).toContain('M0 0L10 20');
  });
});
