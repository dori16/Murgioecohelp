/**
 * Mercato settimanale di Martina Franca (mercoledì mattina).
 *
 * DA VERIFICARE: vie e orari vengono da fonti non ufficiali (nessuna ordinanza pubblicata online trovata a dicembre 2026).
 * Quando il CAN o la Polizia Locale li confermano: aggiornare AREA (e gli orari nei testi) e mettere VERIFIED = true.
 * Spostamenti straordinari (festività, eventi): aggiungerli in CHANGES, o pubblicarli come avviso EcoAlert "Mercati".
 */
import geo from '../data/mercato-geo.json';
import { addDays, isoDate, startOfDay } from './schedule.ts';
import { t } from './i18n.ts';

export const VERIFIED = false;
export const WEEKDAY = 3; // mercoledì
export const CENTER = { lat: 40.70103, lon: 17.3441 };
const AREA_IT = ["Piazza Filippo d'Angiò (Foro Boario)", 'Via Giulio Recupero', 'strade laterali'];
/** Vie del mercato nella lingua scelta (i nomi propri restano uguali). */
export const area = () => AREA_IT.map((s) => t(s));
/** Polilinee delle vie occupate (OpenStreetMap). */
export const LINES = geo.lines as [number, number][][];

/** Date straordinarie: `to` null = mercato annullato, altrimenti spostato a quella data (AAAA-MM-GG). */
export const CHANGES: { from: string; to: string | null; note?: string }[] = [];

/** Prossimo giorno di mercato a partire da oggi (incluso), tenendo conto degli spostamenti. */
export function nextMarket(now = new Date()): { date: Date; moved: boolean } {
  const today = startOfDay(now);
  for (let i = 0; i < 21; i++) {
    const d = addDays(today, i);
    const key = isoDate(d);
    if (CHANGES.some((c) => c.to === key)) return { date: d, moved: true };
    if (d.getDay() === WEEKDAY && !CHANGES.some((c) => c.from === key)) return { date: d, moved: false };
  }
  return { date: today, moved: false };
}

/** 'oggi' / 'domani' se il mercato è vicino (oggi fino alle 14), altrimenti null. */
export function marketSoon(now = new Date()): 'oggi' | 'domani' | null {
  const { date } = nextMarket(now);
  const diff = Math.round((date.getTime() - startOfDay(now).getTime()) / 86400_000);
  if (diff === 0) return now.getHours() < 14 ? 'oggi' : null;
  if (diff === 1) return 'domani';
  return null;
}
