/**
 * Lingue dell'interfaccia. L'italiano è la lingua di partenza: le frasi italiane
 * fanno da chiave e il dizionario inglese le traduce. Una frase senza traduzione
 * resta in italiano, così nulla si rompe se ne aggiungiamo di nuove.
 *
 *   t('Oggi') → 'Today'          t('Ciao {nome}', { nome }) → con segnaposto
 */
import { useSyncExternalStore } from 'react';
import { EN } from './i18n-en.ts';

export type Lang = 'it' | 'en';
export const LANGS: { id: Lang; label: string; flag: string }[] = [
  { id: 'it', label: 'Italiano', flag: 'IT' },
  { id: 'en', label: 'English', flag: 'EN' }
];

const KEY = 'murgio.lang';

function initial(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'it' || saved === 'en') return saved;
  } catch { /* ignora */ }
  const nav = typeof navigator !== 'undefined' ? navigator.language.toLowerCase() : 'it';
  return nav.startsWith('it') ? 'it' : 'en';
}

let lang: Lang = typeof window !== 'undefined' ? initial() : 'it';
const listeners = new Set<() => void>();
if (typeof document !== 'undefined') document.documentElement.lang = lang;

export const getLang = () => lang;

export function setLang(l: Lang) {
  if (l === lang) return;
  lang = l;
  try { localStorage.setItem(KEY, l); } catch { /* ignora */ }
  document.documentElement.lang = l;
  listeners.forEach((f) => f());
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (f) => { listeners.add(f); return () => listeners.delete(f); },
    () => lang,
    () => 'it'
  );
}

export function t(s: string, vars?: Record<string, string | number>): string {
  let out = lang === 'it' ? s : EN[s] ?? s;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
  return out;
}

/** Testo localizzato da un oggetto { it, en } (dati come i monumenti). */
export const loc = (x: { it: string; en: string }) => (lang === 'en' ? x.en : x.it);

/** Locale per date e numeri. */
export const locale = () => (lang === 'en' ? 'en-GB' : 'it-IT');

/** Minuscolo solo in italiano (in inglese giorni e mesi restano maiuscoli). */
export const lower = (s: string) => (lang === 'en' ? s : s.toLowerCase());
