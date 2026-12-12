import { useEffect, useState } from 'react';
import {
  BASE_AREAS, DEFAULT_ADVANCES, DEFAULT_CATEGORIES, type Area, type Category, type PublicEvent
} from './ecoalert.ts';
import { ensurePushSubscription, releasePushIfUnused } from './notify.ts';

/** Preferenze EcoAlert sul dispositivo. Nessun account: il server conosce solo id + chiave casuali. */
export interface EcoPrefs {
  areas: string[];
  categories: Category[];
  advances: number[];
  enabled: boolean;
  followerId?: string;
  followerKey?: string;
  /** l'utente ha letto l'informativa */
  intro: boolean;
}

export const ECO_KEY = 'murgio.ecoalert.v1';
const DEFAULTS: EcoPrefs = { areas: [], categories: DEFAULT_CATEGORIES, advances: DEFAULT_ADVANCES, enabled: false, intro: false };

type L = (p: EcoPrefs) => void;
const listeners = new Set<L>();

export function getEcoPrefs(): EcoPrefs {
  try {
    const raw = localStorage.getItem(ECO_KEY);
    if (raw) return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<EcoPrefs>) };
  } catch { /* si riparte dai default */ }
  return DEFAULTS;
}

export function setEcoPrefs(patch: Partial<EcoPrefs> | ((p: EcoPrefs) => Partial<EcoPrefs>)): EcoPrefs {
  const cur = getEcoPrefs();
  const next = { ...cur, ...(typeof patch === 'function' ? patch(cur) : patch) };
  localStorage.setItem(ECO_KEY, JSON.stringify(next));
  listeners.forEach((l) => l(next));
  return next;
}

export function useEcoPrefs(): EcoPrefs {
  const [p, setP] = useState(getEcoPrefs);
  useEffect(() => {
    listeners.add(setP);
    return () => void listeners.delete(setP);
  }, []);
  return p;
}

// ---------------------------------------------------------------- dati dal server

let areasCache: Area[] | null = null;

export async function loadAreas(): Promise<Area[]> {
  if (areasCache) return areasCache;
  try {
    const r = await fetch('/api/ecoalert/areas');
    if (r.ok) return (areasCache = ((await r.json()) as { areas: Area[] }).areas);
  } catch { /* offline: catalogo di base */ }
  return BASE_AREAS;
}

export function useAreas(): Area[] {
  const [a, setA] = useState<Area[]>(areasCache ?? BASE_AREAS);
  useEffect(() => void loadAreas().then(setA), []);
  return a;
}

const EVENTS_CACHE = 'murgio.ecoalert.events';

export interface EventsState {
  events: PublicEvent[];
  updatedAt: string | null;
  offline: boolean;
  loading: boolean;
}

export async function loadEvents(): Promise<EventsState> {
  try {
    const r = await fetch('/api/ecoalert/events', { cache: 'no-store' });
    if (!r.ok) throw new Error(String(r.status));
    const data = (await r.json()) as { events: PublicEvent[]; updatedAt: string };
    localStorage.setItem(EVENTS_CACHE, JSON.stringify(data));
    return { ...data, offline: false, loading: false };
  } catch {
    const cached = localStorage.getItem(EVENTS_CACHE);
    if (cached) {
      const d = JSON.parse(cached) as { events: PublicEvent[]; updatedAt: string };
      return { events: d.events, updatedAt: d.updatedAt, offline: true, loading: false };
    }
    return { events: [], updatedAt: null, offline: true, loading: false };
  }
}

export function useEvents(): EventsState & { reload: () => void } {
  const [s, setS] = useState<EventsState>(() => {
    const cached = localStorage.getItem(EVENTS_CACHE);
    const d = cached ? (JSON.parse(cached) as { events: PublicEvent[]; updatedAt: string }) : null;
    return { events: d?.events ?? [], updatedAt: d?.updatedAt ?? null, offline: false, loading: true };
  });
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    void loadEvents().then((x) => alive && setS(x));
    const onVisible = () => document.visibilityState === 'visible' && void loadEvents().then((x) => alive && setS(x));
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [n]);
  return { ...s, reload: () => setN((x) => x + 1) };
}

// ---------------------------------------------------------------- iscrizione

async function post(body: object): Promise<{ id: string; key?: string; push: boolean }> {
  const r = await fetch('/api/ecoalert/follow', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? `Errore ${r.status}`);
  return (await r.json()) as { id: string; key?: string; push: boolean };
}

/**
 * Allinea il server alle preferenze locali. Con `askPermission` chiede il permesso notifiche
 * (solo dopo che l'utente ha letto a cosa servono). Ritorna 'push' se le notifiche sono attive.
 */
export async function syncFollow(askPermission = false): Promise<'push' | 'no-push' | 'denied' | 'offline'> {
  const p = getEcoPrefs();
  let subscription: PushSubscriptionJSON | null = null;
  if (p.enabled) {
    const r = await ensurePushSubscription(askPermission);
    if (r === 'denied') {
      setEcoPrefs({ enabled: false });
      return 'denied';
    }
    subscription = r;
  }
  // finché le notifiche sono spente e non c'è un'iscrizione, sul server non serve salvare nulla
  if (!p.enabled && !p.followerId) return 'no-push';
  try {
    const body = {
      id: p.followerId, key: p.followerKey,
      areas: p.areas, categories: p.categories, advances: p.advances,
      enabled: p.enabled, subscription
    };
    let res;
    try {
      res = await post(body);
    } catch (err) {
      // iscrizione cancellata lato server: se ne crea una nuova
      if (p.followerId && /non trovata/i.test((err as Error).message)) res = await post({ ...body, id: undefined, key: undefined });
      else throw err;
    }
    if (res.key) setEcoPrefs({ followerId: res.id, followerKey: res.key });
    if (!p.enabled) await releasePushIfUnused();
    return res.push && p.enabled ? 'push' : 'no-push';
  } catch {
    return 'offline';
  }
}

/** "Cancella i miei dati": rimuove l'iscrizione dal server e azzera le preferenze locali. */
export async function forgetMe(): Promise<void> {
  const p = getEcoPrefs();
  if (p.followerId && p.followerKey) {
    await fetch('/api/ecoalert/follow', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: p.followerId, key: p.followerKey })
    }).catch(() => {});
  }
  localStorage.removeItem(ECO_KEY);
  localStorage.removeItem(EVENTS_CACHE);
  listeners.forEach((l) => l(DEFAULTS));
  await releasePushIfUnused();
}
