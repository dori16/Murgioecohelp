import { reminderText } from './schedule.ts';
import { getPrefs, setPrefs } from './prefs.ts';
import { idbGet, idbSet } from './idb.ts';

export type Support = {
  notifications: boolean;
  push: boolean;
  periodicSync: boolean;
  standalone: boolean;
  ios: boolean;
};

export function detectSupport(): Support {
  const ua = navigator.userAgent;
  const ios = !/android/i.test(ua) &&
    (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return {
    notifications: 'Notification' in window && 'serviceWorker' in navigator,
    push: 'PushManager' in window,
    periodicSync: 'serviceWorker' in navigator && 'periodicSync' in ServiceWorkerRegistration.prototype,
    standalone,
    ios
  };
}

export function permission(): NotificationPermission | 'unsupported' {
  return 'Notification' in window ? Notification.permission : 'unsupported';
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

export async function showNotification(title: string, body: string, tag = 'murgio'): Promise<void> {
  const reg = await registration();
  const opts: NotificationOptions = {
    body,
    tag,
    icon: '/pwa-192.png',
    badge: '/badge-96.png',
    data: { url: '/?tab=oggi' }
  };
  if (reg) await reg.showNotification(title, opts);
  else new Notification(title, opts);
}

export async function sendTestNotification(): Promise<void> {
  const r = reminderText(getPrefs().zoneId);
  await showNotification(
    r ? r.title : 'Domattina niente ritiro',
    r ? r.body : 'Per la tua zona domani non è previsto ritiro: i mastelli restano in casa.',
    'murgio-test'
  );
}

// ---------------------------------------------------------------- push server

interface ServerInfo { publicKey: string }

async function serverInfo(): Promise<ServerInfo | null> {
  try {
    const res = await fetch('/api/push/key', { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as ServerInfo;
  } catch {
    return null;
  }
}

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function syncPushSubscription(enabled: boolean): Promise<'push' | 'local'> {
  try {
    return await syncPush(enabled);
  } catch (err) {
    // Push non disponibile (incognito, browser senza servizio push…): resta il promemoria locale
    console.warn('[murgio] push non disponibile:', err);
    return 'local';
  }
}

async function syncPush(enabled: boolean): Promise<'push' | 'local'> {
  const reg = await registration();
  if (!reg || !('pushManager' in reg)) return 'local';
  const existing = await reg.pushManager.getSubscription();
  if (!enabled) {
    if (existing) {
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ endpoint: existing.endpoint })
      }).catch(() => {});
      await releasePushIfUnused();
    }
    return 'local';
  }
  const info = await serverInfo();
  if (!info) return 'local';
  const sub =
    existing ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(info.publicKey) }));
  const p = getPrefs();
  const res = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      subscription: sub.toJSON(),
      zoneId: p.zoneId,
      time: p.reminder.time,
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone
    })
  }).catch(() => null);
  return res?.ok ? 'push' : 'local';
}

// ---------------------------------------------------------------- iscrizione push condivisa

/** EcoAlert usa la stessa iscrizione push del promemoria serale (letta da localStorage per evitare import circolari). */
function ecoAlertWantsPush(): boolean {
  try {
    return (JSON.parse(localStorage.getItem('murgio.ecoalert.v1') ?? '{}') as { enabled?: boolean }).enabled === true;
  } catch {
    return false;
  }
}

/** Disiscrive il browser dalle push solo se nessuna funzione le usa più. */
export async function releasePushIfUnused(): Promise<void> {
  if (getPrefs().reminder.enabled || ecoAlertWantsPush()) return;
  const reg = await registration();
  const existing = await reg?.pushManager?.getSubscription();
  await existing?.unsubscribe().catch(() => {});
}

/**
 * Restituisce l'iscrizione push del dispositivo, creandola se serve.
 * Con `ask` chiede il permesso; 'denied' se l'utente lo nega, null se le push non sono disponibili.
 */
export async function ensurePushSubscription(ask: boolean): Promise<PushSubscriptionJSON | null | 'denied'> {
  if (!('Notification' in window)) return null;
  if (Notification.permission !== 'granted') {
    if (!ask) return null;
    if ((await Notification.requestPermission()) !== 'granted') return 'denied';
  }
  try {
    const reg = await registration();
    if (!reg || !('pushManager' in reg)) return null;
    const existing = await reg.pushManager.getSubscription();
    if (existing) return existing.toJSON();
    const info = await serverInfo();
    if (!info) return null;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(info.publicKey) });
    return sub.toJSON();
  } catch (err) {
    console.warn('[murgio] push non disponibile:', err);
    return null;
  }
}

async function syncPeriodic(enabled: boolean): Promise<void> {
  const reg = await registration();
  const ps = (reg as (ServiceWorkerRegistration & {
    periodicSync?: { register(tag: string, o: { minInterval: number }): Promise<void>; unregister(tag: string): Promise<void> };
  }) | null)?.periodicSync;
  if (!ps) return;
  try {
    if (enabled) await ps.register('evening-reminder', { minInterval: 60 * 60 * 1000 });
    else await ps.unregister('evening-reminder');
  } catch {
    /* il browser può rifiutare (es. app non installata): resta il timer in pagina */
  }
}

/** Attiva/disattiva il promemoria serale. Ritorna il canale effettivo usato. */
export async function enableReminder(enabled: boolean): Promise<'push' | 'local' | 'denied'> {
  if (enabled) {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      setPrefs((p) => ({ reminder: { ...p.reminder, enabled: false } }));
      return 'denied';
    }
  }
  setPrefs((p) => ({ reminder: { ...p.reminder, enabled } }));
  await syncPeriodic(enabled);
  const channel = await syncPushSubscription(enabled);
  armLocalTimer();
  return enabled ? channel : 'local';
}

/** Da chiamare quando cambiano zona o orario. */
export async function refreshReminder(): Promise<void> {
  const p = getPrefs();
  if (!p.reminder.enabled || permission() !== 'granted') return;
  await syncPushSubscription(true);
  armLocalTimer();
}

// ---------------------------------------------------------------- timer in pagina

let timer: number | undefined;

function msUntil(time: string, now = new Date()): number {
  const [h, m] = time.split(':').map(Number);
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
  return target.getTime() - now.getTime();
}

export async function maybeFireDueReminder(): Promise<boolean> {
  const p = getPrefs();
  if (!p.reminder.enabled || permission() !== 'granted') return false;
  const now = new Date();
  const today = now.toDateString();
  const late = msUntil(p.reminder.time, now) <= 0 && now.getHours() < 23;
  if (!late) return false;
  const last = await idbGet<string>('lastReminder');
  if (last === today) return false;
  const r = reminderText(p.zoneId, now);
  await idbSet('lastReminder', today);
  if (!r) return false;
  await showNotification(r.title, r.body, 'murgio-evening');
  return true;
}

export function armLocalTimer(): void {
  window.clearTimeout(timer);
  const p = getPrefs();
  if (!p.reminder.enabled) return;
  void maybeFireDueReminder();
  let wait = msUntil(p.reminder.time);
  if (wait <= 0) wait += 24 * 3600 * 1000;
  timer = window.setTimeout(() => {
    void maybeFireDueReminder().finally(armLocalTimer);
  }, Math.min(wait, 2 ** 31 - 1));
}
