import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, testDb } from '@/test-utils/noidue-db';

const send = vi.hoisted(() => vi.fn(async (_mail: Mail) => ({ id: 'm1' })));
interface Mail {
  to: string;
  subject: string;
  html: string;
  text?: string;
}
vi.mock('@/lib/server/email', () => ({ createMailer: vi.fn(() => ({ send })) }));
vi.mock('@/lib/server/redis', () => ({ redis: null }));
vi.mock('./web-push', () => ({ sendWebPush: vi.fn(async () => 'sent') }));

import { mailReady, mailWhenDown, notifyAdmins, sendTest } from './notify';
import { sendWebPush } from './web-push';

const NOW = new Date('2026-12-27T20:00:00Z');
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const push = vi.mocked(sendWebPush);

beforeEach(() => {
  vi.stubEnv('NOIDUE_ADMIN_EMAILS', 'owner@example.com, second@example.com');
  vi.stubEnv('APP_URL', 'https://noidue.example/');
  vi.stubEnv('RESEND_API_KEY', 're_test');
  vi.stubEnv('EMAIL_FROM', 'Noidue <ciao@noidue.example>');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

interface Wants {
  mail?: boolean;
  level?: string;
  lang?: string;
  phones?: number;
}
async function owner(email: string, w: Wants = {}): Promise<string> {
  const user = await testDb.user.create({
    data: {
      email,
      emailVerifiedAt: NOW,
      adminProfile: {
        create: {
          totpSecret: 'x',
          totpSince: NOW,
          notifyMail: w.mail ?? false,
          notifyLevel: w.level ?? 'WARN',
          lang: w.lang ?? 'fr',
        },
      },
      adminDevices: {
        create: Array.from({ length: w.phones ?? 0 }, (_, i) => ({
          endpoint: `https://web.push.apple.com/${email}/${i}`,
          p256dh: 'p',
          auth: 'a',
        })),
      },
    },
  });
  return user.id;
}

const alert = (kind: string, severity: string, over: object = {}) =>
  testDb.adminAlert.create({
    data: {
      openKey: `${kind}-${Math.random()}`,
      kind,
      severity,
      service: 'SERVER',
      firstAt: NOW,
      lastAt: NOW,
      ...over,
    },
  });
const told = () => push.mock.calls.map(([device, message]) => [device.endpoint, message.title]);

describeDb('notifyAdmins', () => {
  it('each owner hears of it once, on every phone, in their language', async () => {
    await owner('owner@example.com', { phones: 2 });
    await owner('second@example.com', { phones: 1, lang: 'it', mail: true });
    const a = await alert('database', 'CRIT');
    await Promise.all([notifyAdmins(NOW), notifyAdmins(NOW)]);
    await notifyAdmins(later(1));
    expect(told().sort()).toEqual([
      ['https://web.push.apple.com/owner@example.com/0', 'La base de données ne répond plus'],
      ['https://web.push.apple.com/owner@example.com/1', 'La base de données ne répond plus'],
      ['https://web.push.apple.com/second@example.com/0', 'Il database non risponde più'],
    ]);
    expect(push.mock.calls[0]![1]).toMatchObject({
      body: 'Critique · Serveur et base de données',
      url: `/admin/supervision?alerte=${a.id}`,
      tag: `alert-${a.id}`,
    });
    expect(send).toHaveBeenCalledTimes(1);
    const mail = send.mock.calls[0]![0];
    expect(mail.to).toBe('second@example.com');
    expect(mail.subject).toBe('Noidue · Il database non risponde più');
    expect(mail.text).toContain(`https://noidue.example/admin/supervision?alerte=${a.id}`);
    expect(mail.html).toContain('Il database non risponde più');
  });

  it('only what each one asked for', async () => {
    await owner('owner@example.com', { phones: 1, level: 'CRIT' });
    await owner('second@example.com', { phones: 1, level: 'ALL' });
    await alert('error', 'WARN');
    await alert('late', 'INFO');
    await alert('database', 'CRIT');
    await notifyAdmins(NOW);
    const by = (who: string) => told().filter(([to]) => to!.includes(who)).length;
    expect([by('owner@'), by('second@')]).toEqual([1, 3]);
  });

  it('many at once are told in one message', async () => {
    await owner('owner@example.com', { phones: 1, mail: true });
    for (const kind of ['error', 'media', 'push', 'lost']) await alert(kind, 'WARN');
    await notifyAdmins(NOW);
    expect(push).toHaveBeenCalledTimes(1);
    expect(push.mock.calls[0]![1]).toMatchObject({
      title: '4 nouvelles alertes',
      url: '/admin/supervision',
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0].subject).toBe('Noidue · 4 nouvelles alertes');
  });

  it('nothing for an account taken off the list, suspended, or that never set its code', async () => {
    await owner('gone@example.com', { phones: 1, mail: true });
    const suspended = await owner('owner@example.com', { phones: 1, mail: true });
    await testDb.user.update({ where: { id: suspended }, data: { status: 'SUSPENDED' } });
    const half = await owner('second@example.com', { phones: 1, mail: true });
    await testDb.adminProfile.update({ where: { userId: half }, data: { totpSecret: null } });
    await alert('database', 'CRIT');
    await notifyAdmins(NOW);
    expect(push).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('a phone that turned them off is forgotten, and the mail still leaves', async () => {
    await owner('owner@example.com', { phones: 1, mail: true });
    push.mockResolvedValueOnce('gone');
    await alert('database', 'CRIT');
    await notifyAdmins(NOW);
    expect(await testDb.adminDevice.count()).toBe(0);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('nothing got through: tried again, as long as it is recent', async () => {
    await owner('owner@example.com', { phones: 1, mail: true });
    push.mockResolvedValue('failed');
    send.mockRejectedValue(new Error('resend is down'));
    await alert('database', 'CRIT');
    await notifyAdmins(NOW);
    await notifyAdmins(later(1));
    expect(push).toHaveBeenCalledTimes(2);
    push.mockResolvedValue('sent');
    await notifyAdmins(later(2));
    await notifyAdmins(later(3));
    expect(push).toHaveBeenCalledTimes(3);
    send.mockResolvedValue({ id: 'm1' });

    push.mockClear();
    push.mockResolvedValue('failed');
    send.mockRejectedValue(new Error('resend is down'));
    await alert('error', 'WARN');
    await notifyAdmins(later(61));
    await notifyAdmins(later(62));
    expect(push).toHaveBeenCalledTimes(1);
    push.mockResolvedValue('sent');
    send.mockResolvedValue({ id: 'm1' });
  });

  it('what an alert carries is text: a mail never runs it', async () => {
    await owner('owner@example.com', { mail: true });
    await alert('error', 'WARN', { detail: { route: 'GET /<img src="x">', error: 'A&B' } });
    await notifyAdmins(NOW);
    const { html, text } = send.mock.calls[0]![0];
    expect(html).toContain('GET /&#60;img src=&#34;x&#34;&#62; · A&#38;B');
    expect(html).not.toContain('<img');
    expect(text).toContain('GET /<img src="x"> · A&B');
  });

  it('an alert already handled is not told', async () => {
    await owner('owner@example.com', { phones: 1 });
    await alert('database', 'CRIT', { doneAt: NOW, openKey: null });
    await notifyAdmins(NOW);
    expect(push).not.toHaveBeenCalled();
  });
});

describeDb('sendTest: « Envoyer une alerte de test »', () => {
  it('says what left, and on which channels', async () => {
    const id = await owner('owner@example.com', { phones: 2, mail: true });
    expect(await sendTest(id, 'fr')).toEqual({ phones: 2, mail: true, tried: 3 });
    expect(push.mock.calls[0]![1].title).toBe('Alerte de test');
    expect(send.mock.calls[0]![0].subject).toBe('Noidue · Alerte de test');
  });
  it('no channel at all, or none that works', async () => {
    const none = await owner('owner@example.com');
    expect(await sendTest(none, 'fr')).toEqual({ phones: 0, mail: false, tried: 0 });
    const broken = await owner('second@example.com', { phones: 1 });
    push.mockResolvedValueOnce('failed');
    expect(await sendTest(broken, 'it')).toEqual({ phones: 0, mail: false, tried: 1 });
  });
  it('without the mail service, a mail that was asked for is not a channel', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    expect(mailReady()).toBe(false);
    const id = await owner('owner@example.com', { mail: true });
    expect(await sendTest(id, 'fr')).toEqual({ phones: 0, mail: false, tried: 0 });
    expect(send).not.toHaveBeenCalled();
  });
});

describeDb('mailWhenDown: the database cannot say who to tell', () => {
  it('writes to every address of the server, twice an hour at most, and never throws', async () => {
    await mailWhenDown(NOW);
    await mailWhenDown(later(5));
    expect(send.mock.calls.map(([m]) => m.to)).toEqual(['owner@example.com', 'second@example.com']);
    expect(send.mock.calls[0]![0].subject).toContain('La base de données ne répond plus');
    expect(send.mock.calls[0]![0].text).toContain('Il database non risponde più');
    send.mockRejectedValue(new Error('no'));
    await expect(mailWhenDown(later(31))).resolves.toBeUndefined();
    expect(send).toHaveBeenCalledTimes(4);
    send.mockResolvedValue({ id: 'm1' });
  });
});
