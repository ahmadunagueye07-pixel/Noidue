// La santé de l'app, sans personne dedans : combien de fois elle s'est ouverte,
// combien de fois elle s'est arrêtée d'un coup. Un arrêt brusque ne se raconte
// pas lui-même : c'est l'ouverture suivante qui le découvre, parce que la fois
// d'avant est restée « à l'écran ». Ni compte, ni modèle de téléphone, ni texte.
import { ApiError } from '../api/client';

const KEY = 'salute';
/** Away for longer than this, coming back is another session. */
const SESSION_MS = 30 * 60_000;
/** What the server takes in one report. */
const MAX_SESSIONS = 500;
const MAX_CRASHES = 20;

export interface Phone {
  platform: 'android' | 'ios';
  os?: string | undefined;
  app?: string | undefined;
}

export interface Crash {
  app?: string | undefined;
  os?: string | undefined;
  error?: string | undefined;
}

export interface Report {
  id: string;
  platform: Phone['platform'];
  sessions: number;
  crashes: Crash[];
}

interface Session extends Crash {
  /** On the screen. Still written so at the next start: it stopped abruptly. */
  open: boolean;
  /** When it opened, then when it was last left. */
  at: number;
  /** How long the phone had been on: less at the next start, it went off since. */
  up: number;
  /** One of its screens broke, and it has been said. */
  broken?: boolean;
}

interface Kept {
  last?: Session | undefined;
  /** On its way. It no longer changes: sent twice, it still counts once. */
  sending?: Report | undefined;
  /** What came since, for the next one. */
  sessions: number;
  crashes: Crash[];
}

interface Deps {
  phone: Phone;
  store: {
    get<T>(key: string, fallback: T): Promise<T>;
    set(key: string, value: unknown): Promise<unknown>;
  };
  send: (report: Report) => Promise<unknown>;
  newId: () => string;
  /** Milliseconds since the phone was switched on. */
  uptime: () => Promise<number>;
  now?: () => number;
}

export type Salute = ReturnType<typeof createSalute>;

export function createSalute({ phone, store, send, newId, uptime, now = Date.now }: Deps) {
  const { platform, os, app } = phone;
  let kept: Kept = { sessions: 0, crashes: [] };
  let started = false;
  let screen = '';
  let sending = false;
  let writing: Promise<unknown> = Promise.resolve();

  const save = () =>
    (writing = writing.then(() => store.set(KEY, kept)).catch(() => undefined) as Promise<unknown>);

  /** What happens, in the order it came: first what the last time left. */
  let line: Promise<unknown> = store.get<Kept | null>(KEY, null).then(
    (stored) => {
      kept = { ...kept, ...stored };
    },
    () => undefined,
  );
  const next = <T>(event: () => Promise<T>): Promise<T> => {
    const done = line.then(event);
    line = done.catch(() => undefined);
    return done;
  };

  async function open(at: number) {
    const before = kept.last;
    const starting = !started;
    if (before?.open && !starting) return;
    const up = await uptime().catch(() => 0);
    if (starting) {
      started = true;
      const wentOff = !!before && up > 0 && up < before.up;
      if (before?.error || (before?.open && !wentOff))
        kept.crashes.push({ app: before.app, os: before.os, error: before.error });
    }
    if (starting || !before || at - before.at >= SESSION_MS) {
      kept.sessions++;
      kept.last = { open: true, at, up, app, os };
    } else kept.last = { ...before, open: true, up };
    void save();
    void flush();
  }

  /** The session under way, begun here if the app breaks before it is in front. */
  async function current(): Promise<Session> {
    if (!started) await open(now());
    return kept.last!;
  }

  const named = (err: unknown) => [screen, errorName(err)].filter(Boolean).join('.').slice(0, 60);

  async function flush(): Promise<void> {
    if (sending) return;
    sending = true;
    try {
      while (kept.sending || kept.sessions || kept.crashes.length) {
        kept.sending ??= pack();
        // Written before it leaves: stopped on the way, it keeps its name.
        await save();
        if (!(await arrived(kept.sending))) return;
        kept.sending = undefined;
        await save();
      }
    } finally {
      sending = false;
    }
  }

  function pack(): Report {
    const sessions = Math.min(kept.sessions, MAX_SESSIONS);
    kept.sessions -= sessions;
    return { id: newId(), platform, sessions, crashes: kept.crashes.splice(0, MAX_CRASHES) };
  }

  /** Arrived, or refused for good. Anything else (network, server) waits. */
  const arrived = (report: Report): Promise<boolean> =>
    send(report).then(
      () => true,
      (err: unknown) => err instanceof ApiError && err.status === 400,
    );

  return {
    /** The state of the app, at the start and at each change. */
    to(state: string): void {
      const at = now();
      void next(async () => {
        if (state === 'active') return open(at);
        // A start in the background leaves the time before as it ended.
        if (!started || !kept.last?.open) return;
        kept.last = { ...kept.last, open: false, at };
        void save();
      });
    },
    /** The screen shown: only its name goes with an error. */
    at(segments: readonly string[]): void {
      screen = screenOf(segments);
    },
    /** A fatal error is about to close the app: resolved once it is written. */
    failed(err: unknown): Promise<unknown> {
      return next(async () => {
        const last = await current();
        kept.last = { ...last, error: last.error ?? named(err) };
        await save();
      });
    },
    /** A screen broke, and the app goes on: said at once, once for the session. */
    broke(err: unknown): void {
      void next(async () => {
        const last = await current();
        if (last.broken) return;
        kept.last = { ...last, broken: true };
        kept.crashes.push({ app, os, error: named(err) });
        void save();
        void flush();
      });
    },
  };
}

/** Its technical name only: what an error says may hold a couple's words. */
function errorName(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  return /^[A-Za-z][A-Za-z0-9_$]*$/.test(name) ? name : 'Error';
}

/** « ricordi/[id] » → « ricordi »: the page, never what it shows. */
export const screenOf = (segments: readonly string[]): string =>
  segments
    .filter((s) => /^[a-z][a-z-]*$/.test(s))
    .join('.')
    .replaceAll('-', '_');

/** This phone in two versions, as plain numbers. Null for the web preview. */
export function phoneOf(platform: string, os: unknown, app: unknown): Phone | null {
  if (platform !== 'android' && platform !== 'ios') return null;
  const version = (raw: unknown, form: RegExp) => {
    const v = typeof raw === 'string' ? raw.trim() : '';
    return form.test(v) ? v : undefined;
  };
  return {
    platform,
    os: version(os, /^\d{1,3}(\.\d{1,3}){0,2}$/),
    app: version(app, /^\d{1,3}(\.\d{1,3}){2}$/),
  };
}

/** The header `x-noidue-app`: « android 15; 1.0.3 ». */
export const phoneLine = (phone: Phone | null): string | undefined =>
  phone?.os && phone.app ? `${phone.platform} ${phone.os}; ${phone.app}` : undefined;
