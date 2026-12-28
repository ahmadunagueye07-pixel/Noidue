// GET /admin/sw.js — le petit programme que le navigateur garde pour recevoir
// les alertes quand l'administration est fermée. Il ne lit ni ne garde aucune
// page : il montre la notification, et ouvre l'alerte quand on la touche.
export const runtime = 'nodejs';

const SCRIPT = `
self.addEventListener('install', (e) => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let message = {};
  try {
    message = e.data.json();
  } catch {
    // The browser wants a notification for every message, even an unreadable one.
  }
  e.waitUntil(
    self.registration.showNotification(message.title || 'Noidue', {
      body: message.body,
      tag: message.tag,
      renotify: Boolean(message.tag),
      icon: '/noidue/icon-192.png',
      badge: '/noidue/badge-96.png',
      data: { url: message.url || '/admin/supervision' },
    }),
  );
});

function pageOf(raw) {
  const home = self.location.origin + '/admin';
  if (typeof raw !== 'string') return home;
  const url = new URL(raw, home);
  const ours = url.origin === self.location.origin && /^\\/admin(\\/|$)/.test(url.pathname);
  return ours ? url.href : home;
}

async function open(page) {
  const [mine] = await self.clients.matchAll({ type: 'window' });
  if (!mine) return self.clients.openWindow(page);
  await mine.focus();
  return mine.navigate(page);
}

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(open(pageOf(e.notification.data && e.notification.data.url)));
});
`;

export function GET(): Response {
  return new Response(SCRIPT, {
    headers: {
      'content-type': 'text/javascript; charset=utf-8',
      // Without it, the page /admin itself would be out of its reach.
      'service-worker-allowed': '/admin',
    },
  });
}
