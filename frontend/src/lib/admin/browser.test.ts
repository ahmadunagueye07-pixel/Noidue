import { afterEach, describe, expect, it, vi } from 'vitest';
import { digits, errorText, pushSupport, reachable, send } from './browser';
import { T } from './texts';

afterEach(() => vi.unstubAllGlobals());

function answering(...answers: (Response | Error)[]) {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => {
    const next = answers.shift();
    if (next instanceof Error) throw next;
    return next!;
  });
  vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('document', { cookie: '' });
  return fetch;
}

describe('the server, before the page is read again', () => {
  it('answers, or not: a page that is there is never lost for a cut', async () => {
    const fetch = answering(
      new Response(null, { status: 200 }),
      new Response(null, { status: 502 }),
      new TypeError('Failed to fetch'),
    );
    expect(await reachable()).toBe(true);
    expect(await reachable()).toBe(false);
    expect(await reachable()).toBe(false);
    const [url, init] = fetch.mock.calls[0]!;
    // A file that opens no session and reads no database.
    expect(url).toBe('/admin/manifest.webmanifest');
    expect(init).toMatchObject({ method: 'HEAD', cache: 'no-store' });
  });
});

describe('writing from a page', () => {
  it('says it comes from our page, and gives the answer back', async () => {
    const fetch = answering(Response.json({ codes: ['ND-BETA-AAAA'] }, { status: 201 }));
    expect(await send('POST', 'codes', { count: 1, months: 3 })).toEqual({
      ok: true,
      data: { codes: ['ND-BETA-AAAA'] },
    });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('/api/console/codes');
    expect(init).toMatchObject({
      method: 'POST',
      body: '{"count":1,"months":3}',
      credentials: 'same-origin',
    });
    expect(new Headers(init.headers).get('x-csrf-token')).toBe('console');
  });

  it('repeats the token of a session of the app, when this browser has one', async () => {
    const fetch = answering(Response.json({ ok: true }));
    vi.stubGlobal('document', { cookie: 'a=1; app-csrf=t%3Dk; b=2' });
    await send('DELETE', 'session');
    const [, init] = fetch.mock.calls[0]!;
    expect(new Headers(init.headers).get('x-csrf-token')).toBe('t=k');
    expect(init.body).toBeUndefined();
  });

  it('names what went wrong, and never throws', async () => {
    answering(
      Response.json({ error: 'CODE_TAKEN' }, { status: 409 }),
      new Response('<html>502</html>', { status: 502 }),
      Response.json(null, { status: 500 }),
      new TypeError('fetch failed'),
    );
    const why = async () => {
      const answer = await send('POST', 'coupons', {});
      return answer.ok ? 'ok' : answer.error;
    };
    expect([await why(), await why(), await why(), await why()]).toEqual([
      'CODE_TAKEN',
      'UNKNOWN',
      'UNKNOWN',
      'NETWORK',
    ]);
  });
});

it('every refusal of the server has its words', () => {
  const t = T.fr;
  expect(errorText('NETWORK', 'fr')).toBe(t.errors.network);
  expect(errorText('NOT_FOUND', 'fr')).toBe(t.errors.gone);
  expect(errorText('CODE_TAKEN', 'fr')).toBe(t.coupons.taken);
  expect(errorText('CODE_USED', 'fr')).toBe(t.errors.codeUsed);
  expect(errorText('WRONG_STAGE', 'fr')).toBe(t.errors.wrongStage);
  expect(errorText('LOCKED', 'fr')).toBe(t.signIn.locked);
  expect(errorText('SPENT_CODE', 'fr')).toBe(
    'Ce code a déjà servi. Attendez que votre application affiche le suivant.',
  );
  expect(errorText('SPENT_CODE', 'it')).toBe(
    "Questo codice è già stato usato. Aspetta che l'app mostri il prossimo.",
  );
  expect(errorText('NO_CHANNEL', 'fr')).toBe(t.notify.noChannel);
  expect(errorText('NOT_SENT', 'fr')).toBe(t.notify.notSent);
  expect(errorText('MAIL_NOT_READY', 'it')).toBe(T.it.notify.mailOff);
  for (const other of ['INVALID_INPUT', 'toString', ''])
    expect(errorText(other, 'it')).toBe(T.it.errors.unknown);
});

it('a code is six digits, however it was pasted', () => {
  expect(digits('123 456')).toBe('123456');
  expect(digits('12a3-4567890')).toBe('123456');
  expect(digits('')).toBe('');
});

describe('can this browser receive the alerts', () => {
  const chrome = { worker: true, push: true, permission: 'default', apple: false } as const;

  it('yes, unless its owner said no', () => {
    expect(pushSupport(chrome)).toBe('ready');
    expect(pushSupport({ ...chrome, permission: 'granted' })).toBe('ready');
    expect(pushSupport({ ...chrome, permission: 'denied' })).toBe('blocked');
  });

  it('an iPhone only does it from its home screen', () => {
    const safari = { worker: true, push: false, permission: null, apple: true };
    expect(pushSupport(safari)).toBe('iphone');
    expect(pushSupport({ ...chrome, apple: true })).toBe('ready');
    expect(pushSupport({ ...safari, apple: false })).toBe('unsupported');
    expect(pushSupport({ ...chrome, worker: false })).toBe('unsupported');
  });
});
