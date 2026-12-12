/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { reminderText } from './lib/schedule.ts';
import { idbGet, idbSet } from './lib/idb.ts';
import type { Prefs } from './lib/prefs.ts';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<string | { url: string; revision: string | null }> };

const manifest = self.__WB_MANIFEST ?? [];
precacheAndRoute(manifest);
cleanupOutdatedCaches();

// SPA offline: ogni navigazione risponde con index.html dalla cache (solo build: in dev non c'è precache)
if (manifest.some((e) => (typeof e === 'string' ? e : e.url) === 'index.html')) {
  registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html'), { denylist: [/^\/api\//] }));
}

registerRoute(
  ({ request }) => request.destination === 'image',
  new CacheFirst({ cacheName: 'img', plugins: [new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: 30 * 86400 })] })
);
// mai in cache: push, iscrizioni EcoAlert e pannello amministratore
registerRoute(
  ({ url, request }) =>
    request.method === 'GET' && url.pathname.startsWith('/api/') &&
    !url.pathname.startsWith('/api/push') && !url.pathname.startsWith('/api/admin') && !url.pathname.startsWith('/api/ecoalert/follow'),
  new NetworkFirst()
);

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting();
});

const OPTS = { icon: '/pwa-192.png', badge: '/badge-96.png', tag: 'murgio-evening', data: { url: '/?tab=oggi' } };

async function eveningReminder(force = false): Promise<void> {
  const prefs = await idbGet<Prefs>('prefs');
  if (!prefs?.reminder.enabled) return;
  const now = new Date();
  const [h, m] = prefs.reminder.time.split(':').map(Number);
  const due = now.getHours() * 60 + now.getMinutes() >= h * 60 + m && now.getHours() < 23;
  if (!force && !due) return;
  const today = now.toDateString();
  if ((await idbGet<string>('lastReminder')) === today) return;
  await idbSet('lastReminder', today);
  const r = reminderText(prefs.zoneId, now);
  if (r) await self.registration.showNotification(r.title, { ...OPTS, body: r.body });
}

// Chrome/Edge con app installata: controllo periodico in background
self.addEventListener('periodicsync', (event: Event) => {
  const e = event as ExtendableEvent & { tag: string };
  if (e.tag === 'evening-reminder') e.waitUntil(eveningReminder());
});

// Web Push dal server (funziona anche su iPhone con app aggiunta alla Home)
self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let payload: { title?: string; body?: string; kind?: string; url?: string; tag?: string } = {};
      try {
        payload = event.data?.json() ?? {};
      } catch {
        payload = { body: event.data?.text() };
      }
      if (payload.kind === 'evening') {
        await idbSet('lastReminder', new Date().toDateString());
      }
      // solo percorsi interni: il link della notifica non può portare fuori dall'app
      const url = typeof payload.url === 'string' && payload.url.startsWith('/') && !payload.url.startsWith('//') ? payload.url : OPTS.data.url;
      await self.registration.showNotification(payload.title ?? 'Murgio Eco-Helper', {
        ...OPTS,
        tag: payload.kind === 'evening' ? OPTS.tag : payload.tag ?? 'murgio-news',
        body: payload.body ?? '',
        data: { url },
        ...(payload.kind === 'ecoalert' ? { renotify: true, requireInteraction: false } : {})
      } as NotificationOptions);
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data as { url?: string } | undefined)?.url ?? '/';
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const client = all.find((c) => new URL(c.url).origin === self.location.origin && !new URL(c.url).pathname.startsWith('/admin'));
      if (client) {
        await client.focus();
        (client as WindowClient).navigate?.(url).catch(() => {});
        return;
      }
      await self.clients.openWindow(url);
    })()
  );
});
