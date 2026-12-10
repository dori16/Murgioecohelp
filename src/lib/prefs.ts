import { useEffect, useState } from 'react';
import { DEFAULT_ZONE_ID } from '../data/index.ts';
import { idbSet } from './idb.ts';

export interface Prefs {
  street: string | null;
  zoneId: string;
  reminder: {
    enabled: boolean;
    /** "HH:MM" ora locale */
    time: string;
  };
}

export const DEFAULT_PREFS: Prefs = {
  street: null,
  zoneId: DEFAULT_ZONE_ID,
  reminder: { enabled: false, time: '19:30' }
};

const KEY = 'murgio.prefs.v2';
type Listener = (p: Prefs) => void;
const listeners = new Set<Listener>();

function read(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Prefs>;
      return { ...DEFAULT_PREFS, ...p, reminder: { ...DEFAULT_PREFS.reminder, ...p.reminder } };
    }
    // migrazione dalla via salvata del vecchio sito
    const legacy = localStorage.getItem('murgio_fav_street_v1');
    if (legacy) {
      const l = JSON.parse(legacy) as { street?: string; zoneId?: string };
      return { ...DEFAULT_PREFS, street: l.street ?? null, zoneId: l.zoneId ?? DEFAULT_ZONE_ID };
    }
  } catch {
    /* preferenze corrotte: si riparte dai default */
  }
  return DEFAULT_PREFS;
}

let current = read();
void idbSet('prefs', current).catch(() => {});

export function getPrefs(): Prefs {
  return current;
}

export function setPrefs(patch: Partial<Prefs> | ((p: Prefs) => Partial<Prefs>)): Prefs {
  const delta = typeof patch === 'function' ? patch(current) : patch;
  current = { ...current, ...delta };
  localStorage.setItem(KEY, JSON.stringify(current));
  void idbSet('prefs', current).catch(() => {});
  listeners.forEach((l) => l(current));
  return current;
}

export function usePrefs(): Prefs {
  const [p, setP] = useState(current);
  useEffect(() => {
    listeners.add(setP);
    return () => {
      listeners.delete(setP);
    };
  }, []);
  return p;
}
