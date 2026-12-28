import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/client';
import { createSalute, phoneLine, phoneOf, screenOf, type Report } from './salute';

const MIN = 60_000;
const rest = () => new Promise((r) => setTimeout(r, 5));

function held() {
  let free = () => {};
  const promise = new Promise<void>((resolve) => (free = resolve));
  return { promise, free };
}

/** One phone: what it keeps, its clocks, and a server that counts a report once. */
function phone() {
  const kept = new Map<string, string>();
  const received = new Map<string, Report>();
  let ids = 0;
  const p = {
    now: 1_000_000,
    /** How long the phone has been on. */
    up: 500_000,
    app: '1.0.0' as string | undefined,
    /** `lost`: the server had it, its answer never came back. */
    net: 'ok' as 'ok' | 'off' | 'lost' | 'refused' | 'busy',
    /** Held: the storage, or the answer of the server, takes its time. */
    disk: undefined as Promise<void> | undefined,
    answer: undefined as Promise<void> | undefined,
    calls: [] as Report[],
    received,
    kept,
    sessions: () => [...received.values()].reduce((n, r) => n + r.sessions, 0),
    crashes: () => [...received.values()].flatMap((r) => r.crashes),
    /** The app starts: a new process, on the same phone. */
    start() {
      return createSalute({
        phone: { platform: 'android', os: '15', app: p.app },
        store: {
          get: async <T>(key: string, fallback: T) =>
            kept.has(key) ? (JSON.parse(kept.get(key)!) as T) : fallback,
          set: async (key, value) => {
            const text = JSON.stringify(value);
            await p.disk;
            kept.set(key, text);
          },
        },
        send: async (report) => {
          const r = JSON.parse(JSON.stringify(report)) as Report;
          p.calls.push(r);
          if (p.net === 'off') throw new ApiError('OFFLINE', 0);
          if (p.net === 'busy') throw new ApiError('TOO_MANY_ATTEMPTS', 429);
          if (p.net === 'refused') throw new ApiError('INVALID_INPUT', 400);
          if (!received.has(r.id)) received.set(r.id, r);
          if (p.net === 'lost') throw new ApiError('OFFLINE', 0, true);
          await p.answer;
        },
        newId: () => `id-${++ids}`,
        now: () => p.now,
        uptime: async () => p.up,
      });
    },
    /** Time goes by, the phone stays on. */
    wait(ms: number) {
      p.now += ms;
      p.up += ms;
    },
  };
  return p;
}

describe('sessions', () => {
  it('opened and left: one session, no crash, on any number of openings', async () => {
    const p = phone();
    for (let i = 0; i < 3; i++) {
      const app = p.start();
      app.to('active');
      await rest();
      p.wait(5 * MIN);
      app.to('background');
      await rest();
      p.wait(3 * 60 * MIN);
    }
    expect([p.sessions(), p.crashes()]).toEqual([3, []]);
  });

  it('back within half an hour is the same session; after, a new one', async () => {
    const p = phone();
    const app = p.start();
    app.to('active');
    await rest();
    app.to('background');
    p.wait(29 * MIN);
    app.to('active');
    await rest();
    expect(p.sessions()).toBe(1);
    app.to('background');
    await rest();
    p.wait(30 * MIN);
    app.to('active');
    await rest();
    expect([p.sessions(), p.crashes()]).toEqual([2, []]);
  });

  it('a long evening with the app open is one session', async () => {
    const p = phone();
    const app = p.start();
    app.to('active');
    await rest();
    p.wait(90 * MIN);
    app.to('inactive');
    app.to('active');
    await rest();
    expect(p.sessions()).toBe(1);
  });

  it('started in the background, it counts once it comes to the front', async () => {
    const p = phone();
    const app = p.start();
    app.to('background');
    await rest();
    expect(p.calls).toEqual([]);
    app.to('active');
    await rest();
    expect(p.sessions()).toBe(1);
  });
});

describe('abrupt stops', () => {
  it('stopped while on the screen: said at the next opening, with the version that stopped', async () => {
    const p = phone();
    p.start().to('active');
    await rest();
    p.wait(8 * 60 * MIN);
    p.app = '1.0.1';
    p.start().to('active');
    await rest();
    expect([p.sessions(), p.crashes()]).toEqual([2, [{ app: '1.0.0', os: '15' }]]);
    // Said once: the one after ends well.
    p.start().to('background');
    await rest();
    expect(p.crashes()).toHaveLength(1);
  });

  it('woken in the background after it: still said, once it comes to the front', async () => {
    const p = phone();
    p.start().to('active');
    await rest();
    p.wait(MIN);
    const app = p.start();
    app.to('background');
    await rest();
    app.to('active');
    await rest();
    expect(p.crashes()).toHaveLength(1);
  });

  it('closed from the list of open apps: not a crash (iPhone says « inactive »)', async () => {
    for (const away of ['background', 'inactive']) {
      const p = phone();
      const app = p.start();
      app.to('active');
      await rest();
      app.to(away);
      await rest();
      p.wait(MIN);
      p.start().to('active');
      await rest();
      expect(p.crashes()).toEqual([]);
    }
  });

  it('the phone itself went off or restarted: not a crash of the app', async () => {
    const p = phone();
    p.start().to('active');
    await rest();
    p.now += 60 * MIN;
    p.up = 40_000;
    p.start().to('active');
    await rest();
    expect([p.sessions(), p.crashes()]).toEqual([2, []]);
  });

  it('the same with an app kept in memory for days: the last opening counts, not the first', async () => {
    const p = phone();
    const app = p.start();
    app.to('active');
    await rest();
    app.to('background');
    p.wait(40 * 60 * MIN);
    app.to('active');
    await rest();
    // The battery dies on the page; the phone is on for two hours when the app opens again.
    p.now += 10 * 60 * MIN;
    p.up = 120 * MIN;
    p.start().to('active');
    await rest();
    expect([p.sessions(), p.crashes()]).toEqual([3, []]);
  });

  it('a fatal error leaves its name, and the screen it came from', async () => {
    const p = phone();
    const app = p.start();
    app.to('active');
    app.at(['(tabs)', 'giochi']);
    await app.failed(new TypeError('undefined is not a function, « Ti amo »'));
    // Written before the app closes, not after: that is what `failed` waits for.
    p.start().to('active');
    await rest();
    expect(p.crashes()).toEqual([{ app: '1.0.0', os: '15', error: 'giochi.TypeError' }]);
    expect(JSON.stringify(p.calls)).not.toContain('Ti amo');
  });

  it('a fatal error known: counted even if the phone went off after', async () => {
    const p = phone();
    const app = p.start();
    app.to('active');
    await app.failed(new RangeError('x'));
    p.up = 10;
    p.start().to('active');
    await rest();
    expect(p.crashes()).toEqual([{ app: '1.0.0', os: '15', error: 'RangeError' }]);
  });

  it('an app that breaks as it starts, before it is in front: a session and its crash', async () => {
    const p = phone();
    for (let i = 0; i < 2; i++) {
      await p.start().failed(new ReferenceError('x'));
      p.wait(MIN);
    }
    p.start().to('active');
    await rest();
    expect(p.sessions()).toBe(3);
    expect(p.crashes().map((c) => c.error)).toEqual(['ReferenceError', 'ReferenceError']);
  });
});

describe('a screen that breaks', () => {
  it('is said at once, and once for the session', async () => {
    const p = phone();
    const app = p.start();
    app.to('active');
    app.at(['ricordi', '[id]']);
    app.broke(new TypeError('x'));
    app.broke(new TypeError('x'));
    await rest();
    expect(p.crashes()).toEqual([{ app: '1.0.0', os: '15', error: 'ricordi.TypeError' }]);
    app.to('background');
    await rest();
    p.wait(MIN);
    p.start().to('active');
    await rest();
    expect(p.crashes()).toHaveLength(1);
  });
});

describe('sending', () => {
  it('no network: everything waits, then leaves', async () => {
    const p = phone();
    p.net = 'off';
    for (let i = 0; i < 4; i++) {
      p.start().to('active');
      await rest();
      p.wait(60 * MIN);
    }
    expect(p.sessions()).toBe(0);
    p.net = 'ok';
    p.start().to('active');
    await rest();
    expect(p.sessions()).toBe(5);
    expect(p.crashes()).toHaveLength(4);
    // Two reports at most: the one tried first, and all that came since.
    expect(p.received.size).toBe(2);
  });

  it('the answer lost on the way: sent again under the same name, counted once', async () => {
    const p = phone();
    p.net = 'lost';
    const app = p.start();
    app.to('active');
    await rest();
    app.to('background');
    p.wait(40 * MIN);
    app.to('active');
    await rest();
    expect(new Set(p.calls.map((c) => c.id)).size).toBe(1);
    expect(p.calls.every((c) => c.sessions === 1)).toBe(true);
    p.net = 'ok';
    app.to('background');
    app.to('active');
    await rest();
    expect(p.sessions()).toBe(2);
  });

  it('it tries again as soon as one comes back, not only at a new session', async () => {
    const p = phone();
    p.net = 'busy';
    const app = p.start();
    app.to('active');
    await rest();
    p.net = 'ok';
    app.to('background');
    p.wait(MIN);
    app.to('active');
    await rest();
    expect(p.sessions()).toBe(1);
  });

  it('refused for good: dropped, and the next ones pass', async () => {
    const p = phone();
    p.net = 'refused';
    p.start().to('active');
    await rest();
    expect(p.calls).toHaveLength(1);
    p.net = 'ok';
    p.start().to('active');
    await rest();
    expect(p.sessions()).toBe(1);
  });

  it('two events while it is sending: one call at a time', async () => {
    const p = phone();
    const app = p.start();
    app.to('active');
    app.to('background');
    app.to('active');
    app.broke(new Error('x'));
    await rest();
    expect(p.sessions()).toBe(1);
    expect(p.crashes()).toHaveLength(1);
    expect(new Set(p.calls.map((c) => c.id)).size).toBe(p.calls.length);
  });

  it('while the server is answering, the same report does not leave again', async () => {
    const p = phone();
    const { promise, free } = held();
    p.answer = promise;
    const app = p.start();
    app.to('active');
    await rest();
    app.broke(new Error('x'));
    await rest();
    expect(p.calls).toHaveLength(1);
    free();
    await rest();
    expect(p.calls).toHaveLength(2);
    expect([p.sessions(), p.crashes().length]).toEqual([1, 1]);
  });

  it('leaves once it is written: stopped on the way, it keeps its name', async () => {
    const p = phone();
    const { promise, free } = held();
    p.disk = promise;
    p.start().to('active');
    await rest();
    expect(p.calls).toEqual([]);
    free();
    p.answer = held().promise; // the server has it, the app stops before it knows
    await rest();
    p.answer = undefined;
    p.start().to('active');
    await rest();
    expect(p.calls[1]).toEqual(p.calls[0]);
    expect(p.sessions()).toBe(2);
  });

  it('never more than the server takes in one report', async () => {
    const p = phone();
    p.kept.set(
      'salute',
      JSON.stringify({ sessions: 720, crashes: Array.from({ length: 45 }, () => ({ os: '15' })) }),
    );
    p.start().to('active');
    await rest();
    expect(p.sessions()).toBe(721);
    expect(p.crashes()).toHaveLength(45);
    for (const c of p.calls) {
      expect(c.sessions).toBeLessThanOrEqual(500);
      expect(c.crashes.length).toBeLessThanOrEqual(20);
    }
  });

  it('nothing to say: no call', async () => {
    const p = phone();
    const app = p.start();
    app.to('active');
    await rest();
    app.to('background');
    app.to('active');
    await rest();
    expect(p.calls).toHaveLength(1);
  });
});

it('storage that does not answer never stops the app', async () => {
  const sent: Report[] = [];
  const app = createSalute({
    phone: { platform: 'ios', os: undefined, app: undefined },
    store: {
      get: () => Promise.reject(new Error('unreadable')),
      set: () => Promise.reject(new Error('full')),
    },
    send: async (r) => void sent.push(r),
    newId: () => 'one',
    now: () => 0,
    uptime: () => Promise.reject(new Error('unknown')),
  });
  app.to('active');
  await app.failed('not even an error');
  await rest();
  expect(sent).toEqual([{ id: 'one', platform: 'ios', sessions: 1, crashes: [] }]);
});

describe('what the server hears about the phone', () => {
  it('two versions, as numbers only; nothing at all for the web preview', () => {
    expect(phoneOf('android', '15', '1.0.0')).toEqual({
      platform: 'android',
      os: '15',
      app: '1.0.0',
    });
    expect(phoneOf('ios', ' 18.1.1 ', '1.0.0')?.os).toBe('18.1.1');
    expect(phoneOf('android', '8.1.0', '1.0.0')?.os).toBe('8.1.0');
    for (const odd of [null, undefined, '', 'REL', '15-beta', '4.4.4.2', '1234'])
      expect(phoneOf('android', odd, odd)).toEqual({ platform: 'android' });
    // The server wants the three numbers of the app.
    expect(phoneOf('ios', '18', '1.0')).toEqual({ platform: 'ios', os: '18' });
    expect(phoneOf('web', '18', '1.0.0')).toBeNull();
  });

  it('one line for the alerts, or nothing', () => {
    expect(phoneLine(phoneOf('android', '15', '1.0.3'))).toBe('android 15; 1.0.3');
    expect(phoneLine(phoneOf('ios', '18.1.1', '1.0.3'))).toBe('ios 18.1.1; 1.0.3');
    expect(phoneLine(phoneOf('ios', null, '1.0.3'))).toBeUndefined();
    expect(phoneLine(phoneOf('ios', '18', '1.0'))).toBeUndefined();
    expect(phoneLine(phoneOf('web', '18', '1.0.3'))).toBeUndefined();
  });

  it('a screen by its name, never by what it shows', () => {
    expect(screenOf(['(tabs)', 'giochi'])).toBe('giochi');
    expect(screenOf(['ricordi', '[id]'])).toBe('ricordi');
    expect(screenOf(['inizio', 'gia-in-coppia'])).toBe('inizio.gia_in_coppia');
    expect(screenOf(['invito', '[code]'])).toBe('invito');
    expect(screenOf(['+not-found'])).toBe('');
    expect(screenOf([])).toBe('');
  });
});
