/** Tipi e client della sezione "Città" (statistiche, ambiente, guida). Condiviso col server. */
import { useEffect, useState } from 'react';
import snapshot from '../data/stats-snapshot.json';
import luoghiSnapshot from '../data/luoghi-snapshot.json';

export interface StatsRow { m: number; rd: number; dif: number; ind: number; pc: number }
export interface StatsData {
  updatedAt: string;
  comune: Record<string, StatsRow[]>;
  puglia: Record<string, number>;
  source: 'live' | 'cache' | 'snapshot';
}
export interface AmbienteItem {
  id: number;
  type: 'event' | 'news';
  title: string;
  abstract: string;
  published: string;
  start?: string;
  end?: string;
  place?: string;
  url: string;
}

/** Evento in città dal Comune (tutte le categorie), con coordinate quando ci sono. */
export interface CityEvent {
  id: number;
  title: string;
  abstract: string;
  start: string;
  end: string;
  place?: string;
  lat?: number;
  lon?: number;
  url: string;
}
export type PlaceKind = 'mangiare' | 'bere' | 'svago';
/** Locale da OpenStreetMap: n nome, k categoria, a amenity OSM, cu cucina, oh orari (formato OSM). */
export interface Place { id: string; n: string; k: PlaceKind; a: string; lat: number; lon: number; addr?: string; cu?: string; oh?: string; web?: string; tel?: string }

export const ORP_URL = 'https://pugliacon.regione.puglia.it/orp/public/servizi/rsu-per-comune';
export const COMUNE_AMBIENTE_URL = 'https://www.comune.martinafranca.ta.it/Argomenti/Gestione-dell-ambiente';

const SNAPSHOT: StatsData = { updatedAt: '', comune: snapshot.comune as StatsData['comune'], puglia: snapshot.puglia, source: 'snapshot' };

function useRemote<T>(url: string, cacheKey: string, fallback: T): { data: T; offline: boolean } {
  const [state, setState] = useState(() => {
    try {
      const c = localStorage.getItem(cacheKey);
      if (c) return { data: JSON.parse(c) as T, offline: false };
    } catch { /* ignora */ }
    return { data: fallback, offline: false };
  });
  useEffect(() => {
    let alive = true;
    fetch(url)
      .then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        if (!alive) return;
        localStorage.setItem(cacheKey, JSON.stringify(d));
        setState({ data: d, offline: false });
      })
      .catch(() => alive && setState((s) => ({ ...s, offline: true })));
    return () => { alive = false; };
  }, [url, cacheKey]);
  return state;
}

export const useStats = () => useRemote<StatsData>('/api/citta/stats', 'murgio.citta.stats', SNAPSHOT);
export const useAmbiente = () =>
  useRemote<{ updatedAt: string; items: AmbienteItem[] }>('/api/citta/ambiente', 'murgio.citta.ambiente', { updatedAt: '', items: [] });

export const useEventi = () =>
  useRemote<{ updatedAt: string; items: CityEvent[] }>('/api/citta/eventi', 'murgio.citta.eventi', { updatedAt: '', items: [] });
export const useLuoghi = () =>
  useRemote<{ updatedAt: string; places: Place[] }>('/api/citta/luoghi', 'murgio.citta.luoghi', luoghiSnapshot as { updatedAt: string; places: Place[] });

/** Ultimo mese disponibile e confronto con lo stesso mese dell'anno prima. */
export function latest(s: StatsData) {
  const years = Object.keys(s.comune).sort();
  const y = years.at(-1)!;
  const row = s.comune[y].at(-1)!;
  const prev = s.comune[String(Number(y) - 1)]?.find((r) => r.m === row.m);
  return { year: Number(y), row, prev };
}

/** Totali annui (solo mesi disponibili). */
export function yearTotals(rows: StatsRow[]) {
  const dif = rows.reduce((a, r) => a + r.dif, 0);
  const ind = rows.reduce((a, r) => a + r.ind, 0);
  return { dif, ind, tot: dif + ind, rd: dif + ind ? (dif / (dif + ind)) * 100 : 0, months: rows.length };
}

export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Riduce la foto a max 1280 px in JPEG prima dell'invio (meno dati, nessun EXIF/GPS). */
export async function shrinkPhoto(file: File, max = 1280): Promise<string> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.toDataURL('image/jpeg', 0.82);
}
