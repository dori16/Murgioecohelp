/**
 * "Cosa sto guardando?" senza internet e senza AI: GPS + bussola del telefono.
 * I luoghi della guida sono pochi e fissi, quindi basta sapere dove sei e verso
 * dove punti il telefono per capire quale edificio hai davanti.
 */
import { useEffect, useRef, useState } from 'react';
import { MONUMENTS, type Monument } from '../data/monuments.ts';
import { distanceKm } from './citta.ts';

export type Pos = { lat: number; lon: number; acc: number };

const rad = Math.PI / 180;

/** Direzione dalla posizione a al punto b, in gradi da nord (0–360). */
export function bearingDeg(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const y = Math.sin((b.lon - a.lon) * rad) * Math.cos(b.lat * rad);
  const x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((b.lon - a.lon) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

/** Differenza con segno tra due direzioni, in [-180, 180). */
export const angleDiff = (a: number, b: number) => ((a - b + 540) % 360) - 180;

// i luoghi "estesi" (centro storico, villa, valle, bosco) non si inquadrano: si attraversano
const POINTABLE = new Set<Monument['kind']>(['chiesa', 'palazzo', 'porta', 'torre']);
const MAX_M = 300;   // oltre, in centro storico, un edificio non si vede davvero
const NEAR_M = 20;   // se ci sei praticamente sopra, la direzione non conta

export type Target = { m: Monument; dist: number; bearing: number; off: number | null };

/**
 * Sceglie il luogo inquadrato. Con la bussola: il più allineato al puntamento,
 * con una tolleranza che cresce quando l'edificio è vicino (sembra più largo).
 * Senza bussola: il più vicino.
 */
export function pickTarget(here: Pos, heading: number | null): { target: Target | null; nearby: Target[] } {
  const all: Target[] = MONUMENTS.filter((m) => m.lat != null && POINTABLE.has(m.kind)).map((m) => {
    const p = { lat: m.lat!, lon: m.lon! };
    const dist = distanceKm(here, p) * 1000;
    const bearing = bearingDeg(here, p);
    return { m, dist, bearing, off: heading == null ? null : angleDiff(bearing, heading) };
  });
  const nearby = all.filter((x) => x.dist <= MAX_M).sort((a, b) => a.dist - b.dist);
  if (!nearby.length) return { target: null, nearby };
  if (heading == null) return { target: nearby[0], nearby };

  // l'incertezza del GPS allarga la tolleranza: con 30 m di errore a 60 m di distanza
  // la direzione "vera" può essere spostata di parecchi gradi
  let best: Target | null = null;
  let bestScore = Infinity;
  for (const x of nearby) {
    if (x.dist <= NEAR_M) return { target: x, nearby };
    const tol = 12 + Math.atan(18 / x.dist) / rad + Math.atan(Math.min(here.acc, 40) / x.dist) / rad * 0.5;
    const a = Math.abs(x.off!);
    if (a > tol) continue;
    const score = a / tol + x.dist / MAX_M;
    if (score < bestScore) { bestScore = score; best = x; }
  }
  return { target: best, nearby };
}

// ------------------------------------------------------------------ sensori

type OrientationEventIOS = DeviceOrientationEvent & { webkitCompassHeading?: number };
type OrientationCtor = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };

/**
 * Bussola. Va avviata da un tocco dell'utente (su iPhone chiede il permesso).
 * Restituisce la direzione verso cui punta il retro del telefono, smussata.
 */
export function useCompass(active: boolean) {
  const [heading, setHeading] = useState<number | null>(null);
  const [status, setStatus] = useState<'idle' | 'on' | 'denied' | 'none'>('idle');
  const smooth = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!active) return;
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) { setStatus('none'); return; }
    let got = false;
    const onEvent = (e: Event) => {
      const ev = e as OrientationEventIOS;
      let h: number | null = null;
      if (typeof ev.webkitCompassHeading === 'number' && !Number.isNaN(ev.webkitCompassHeading)) h = ev.webkitCompassHeading;
      else if ((ev.absolute || e.type === 'deviceorientationabsolute') && ev.alpha != null) h = 360 - ev.alpha;
      if (h == null) return;
      h = (h + (screen.orientation?.angle ?? 0) + 360) % 360;
      got = true;
      // media circolare: evita il salto 359° → 0°
      const s = smooth.current ?? { x: Math.cos(h * rad), y: Math.sin(h * rad) };
      s.x = s.x * 0.75 + Math.cos(h * rad) * 0.25;
      s.y = s.y * 0.75 + Math.sin(h * rad) * 0.25;
      smooth.current = s;
      setHeading((Math.atan2(s.y, s.x) / rad + 360) % 360);
      setStatus('on');
    };
    const absolute = 'ondeviceorientationabsolute' in window;
    const type = absolute ? 'deviceorientationabsolute' : 'deviceorientation';
    window.addEventListener(type, onEvent);
    // se dopo 2 s non arriva niente il telefono non ha la bussola (o il browser non la espone)
    const timer = window.setTimeout(() => { if (!got) setStatus('none'); }, 2000);
    return () => { window.removeEventListener(type, onEvent); window.clearTimeout(timer); smooth.current = null; };
  }, [active]);

  return { heading, status, setStatus };
}

/** Su iPhone il permesso per la bussola va chiesto dentro il tocco: chiamala nel click. */
export async function askCompassPermission(): Promise<boolean> {
  const C = (typeof window !== 'undefined' ? window.DeviceOrientationEvent : undefined) as OrientationCtor | undefined;
  if (!C?.requestPermission) return true;
  try { return (await C.requestPermission()) === 'granted'; } catch { return false; }
}

/** Posizione continua ad alta precisione (il GPS funziona anche offline). */
export function useWatchPosition(active: boolean) {
  const [pos, setPos] = useState<Pos | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!active) return;
    if (!('geolocation' in navigator)) { setError('unavailable'); return; }
    const id = navigator.geolocation.watchPosition(
      (p) => { setPos({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }); setError(null); },
      (e) => setError(e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 20_000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [active]);
  return { pos, error };
}
