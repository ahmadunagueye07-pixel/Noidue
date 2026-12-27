import { describe, expect, it, vi } from 'vitest';
import { GET } from './route';

type Handler = (event: { waitUntil: (work: Promise<unknown>) => void }) => void;

/** Runs the real script in a browser made of what it asks for. */
async function worker(open: string[] = []) {
  const handlers = new Map<string, Handler>();
  const windows = open.map((url) => {
    const page = { url, navigate: vi.fn(async (_to: string) => page), focus: vi.fn() };
    page.focus.mockResolvedValue(page);
    return page;
  });
  const self = {
    addEventListener: (type: string, handler: Handler) => handlers.set(type, handler),
    skipWaiting: vi.fn(async () => {}),
    location: { origin: 'https://noidue.app' },
    registration: { showNotification: vi.fn(async (_title: string, _options: object) => {}) },
    clients: {
      claim: vi.fn(async () => {}),
      matchAll: vi.fn(async (_filter: object) => windows),
      openWindow: vi.fn(async (_url: string) => null),
    },
  };
  new Function('self', await GET().text())(self);
  const fire = async (type: string, event: object = {}) => {
    const work: Promise<unknown>[] = [];
    handlers.get(type)!({ ...event, waitUntil: (p: Promise<unknown>) => work.push(p) });
    await Promise.all(work);
  };
  return { self, windows, fire };
}

const push = (message: object) => ({ data: { json: () => message } });
const click = (url: unknown) => ({ notification: { close: vi.fn(), data: { url } } });

describe('GET /admin/sw.js', () => {
  it('is a script for every page of the administration', () => {
    const { headers } = GET();
    expect(headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(headers.get('service-worker-allowed')).toBe('/admin');
  });

  it('shows the alert it receives, once per alert', async () => {
    const { self, fire } = await worker();
    await fire(
      'push',
      push({ title: 'Critique', body: 'Envois', url: '/admin/supervision?alerte=a1', tag: 'a1' }),
    );
    expect(self.registration.showNotification).toHaveBeenCalledWith('Critique', {
      body: 'Envois',
      tag: 'a1',
      renotify: true,
      icon: '/noidue/icon-192.png',
      badge: '/noidue/badge-96.png',
      data: { url: '/admin/supervision?alerte=a1' },
    });
  });

  it('still shows something for a message it cannot read', async () => {
    const { self, fire } = await worker();
    await fire('push', { data: null });
    expect(self.registration.showNotification).toHaveBeenCalledWith(
      'Noidue',
      expect.objectContaining({ renotify: false, data: { url: '/admin/supervision' } }),
    );
  });

  it('opens the alert in the window that is already there', async () => {
    const { self, windows, fire } = await worker(['https://noidue.app/admin/abonnements']);
    const event = click('/admin/supervision?alerte=a1');
    await fire('notificationclick', event);
    expect(event.notification.close).toHaveBeenCalled();
    expect(windows[0]!.focus).toHaveBeenCalled();
    expect(windows[0]!.navigate).toHaveBeenCalledWith(
      'https://noidue.app/admin/supervision?alerte=a1',
    );
    expect(self.clients.openWindow).not.toHaveBeenCalled();
  });

  it('opens a window when there is none', async () => {
    const { self, fire } = await worker();
    await fire('notificationclick', click('/admin/supervision?alerte=a1'));
    expect(self.clients.openWindow).toHaveBeenCalledWith(
      'https://noidue.app/admin/supervision?alerte=a1',
    );
  });

  it('never opens anything but the administration', async () => {
    for (const url of [
      'https://evil.example/admin',
      '//evil.example',
      '/administrators',
      7,
      null,
    ]) {
      const { self, fire } = await worker();
      await fire('notificationclick', click(url));
      expect(self.clients.openWindow).toHaveBeenCalledWith('https://noidue.app/admin');
    }
  });

  it('serves the pages already open as soon as it is installed', async () => {
    const { self, fire } = await worker();
    await fire('install');
    await fire('activate');
    expect(self.skipWaiting).toHaveBeenCalled();
    expect(self.clients.claim).toHaveBeenCalled();
  });
});
