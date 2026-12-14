import { AGRO_DATES, ZONE_BY_ID, type Fraction, type Zone } from '../data/index.ts';
import { getLang, t } from './i18n.ts';

export const DAYS_IT = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];
export const DAYS_SHORT = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
export const MONTHS_IT = [
  'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'
];

const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAYS_SHORT_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_DE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const DAYS_SHORT_DE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONTHS_DE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const pickL = <T,>(it: T, en: T, de: T): T => (getLang() === 'en' ? en : getLang() === 'de' ? de : it);

/** Nome del giorno (0 = domenica) nella lingua dell'interfaccia. */
export const dayName = (i: number) => pickL(DAYS_IT, DAYS_EN, DAYS_DE)[i];
/** Abbreviazioni da lunedì a domenica. */
export const daysShort = () => pickL(DAYS_SHORT, DAYS_SHORT_EN, DAYS_SHORT_DE);
export const monthName = (i: number) => pickL(MONTHS_IT, MONTHS_EN, MONTHS_DE)[i];
/** Nome di una frazione nella lingua dell'interfaccia. */
export const fractionName = (f: string) => t(f);

const DAY_MS = 86_400_000;

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

export function isoDate(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function isAgro(zone: Zone): boolean {
  return zone.type === 'agro' || zone.biweekly === true;
}

/** Frazioni ritirate in quella data (il mattino). Si espongono la sera prima. */
export function fractionsOn(zone: Zone, date: Date): Fraction[] {
  const d = startOfDay(date);
  if (isAgro(zone)) {
    const exact = AGRO_DATES[zone.id] ?? {};
    const hit = exact[isoDate(d)];
    if (hit) return [...hit];
    if (d.getFullYear() <= 2027) return [];
    // Oltre il 2027: proiezione sulla cadenza quattordicinale delle date ufficiali.
    for (const [ref, fr] of Object.entries(exact)) {
      const [y, m, day] = ref.split('-').map(Number);
      const refDate = new Date(y, m - 1, day);
      const diff = Math.round((d.getTime() - refDate.getTime()) / DAY_MS);
      if (diff > 0 && diff % 14 === 0) return [...fr];
    }
    return [];
  }
  return (zone.schedule[String(d.getDay())] ?? []).filter(
    (f) => !f.startsWith('Nessun') && !f.includes('Riposo')
  ) as Fraction[];
}

export interface Pickup {
  date: Date;
  fractions: Fraction[];
}

export function upcomingPickups(zone: Zone, from: Date, count = 4, includeFrom = false): Pickup[] {
  const out: Pickup[] = [];
  let cursor = startOfDay(includeFrom ? from : addDays(from, 1));
  for (let i = 0; i < 70 && out.length < count; i++) {
    const fractions = fractionsOn(zone, cursor);
    if (fractions.length) out.push({ date: cursor, fractions });
    cursor = addDays(cursor, 1);
  }
  return out;
}

/** Cosa va esposto stasera (= ritiro di domattina). */
export function tonight(zone: Zone, now = new Date()): Pickup {
  const tomorrow = addDays(startOfDay(now), 1);
  return { date: tomorrow, fractions: fractionsOn(zone, tomorrow) };
}

export function formatDay(d: Date): string {
  if (getLang() === 'de') return `${DAYS_DE[d.getDay()]}, ${d.getDate()}. ${MONTHS_DE[d.getMonth()]}`;
  return `${dayName(d.getDay())} ${d.getDate()} ${monthName(d.getMonth())}`;
}

export function relativeDayLabel(d: Date, now = new Date()): string {
  const diff = Math.round((startOfDay(d).getTime() - startOfDay(now).getTime()) / DAY_MS);
  if (diff === 0) return t('Oggi');
  if (diff === 1) return t('Domani');
  if (diff === 2) return t('Dopodomani');
  return dayName(d.getDay());
}

export function joinFractions(fr: Fraction[]): string {
  const names = fr.map(fractionName);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} ${t('e')} ${names[names.length - 1]}`;
}

/** Testo della notifica serale per una zona, o null se domattina non c'è ritiro. */
export function reminderText(zoneId: string, now = new Date()): { title: string; body: string } | null {
  const zone = ZONE_BY_ID[zoneId];
  if (!zone) return null;
  const t = tonight(zone, now);
  if (!t.fractions.length) return null;
  const centro = zone.id === 'u_centro';
  return {
    title: `Stasera: ${joinFractions(t.fractions)}`,
    body: centro
      ? `Ritiro ${formatDay(t.date).toLowerCase()}. Fuori dalle 20:00 alle 06:00 — nel centro storico la mattina, 05:00–08:00.`
      : `Ritiro ${formatDay(t.date).toLowerCase()}. Esponi i mastelli dalle 20:00, entro le 06:00.`
  };
}

export function buildIcs(zone: Zone, from = new Date(2026, 0, 1), to = new Date(2027, 11, 31)): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Murgio Eco-Helper//Martina Franca//IT',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:Raccolta ${zone.name}`
  ];
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  for (let d = startOfDay(from); d <= to; d = addDays(d, 1)) {
    const fr = fractionsOn(zone, d);
    if (!fr.length) continue;
    const ymd = isoDate(d).replace(/-/g, '');
    const eve = isoDate(addDays(d, -1)).replace(/-/g, '');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${zone.id}-${ymd}@murgio-eco-helper`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${eve}T200000`,
      `DTEND:${eve}T203000`,
      `SUMMARY:Esponi ${fr.join(' + ')}`,
      `DESCRIPTION:Ritiro del ${formatDay(d)} · ${zone.name}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT30M',
      'ACTION:DISPLAY',
      `DESCRIPTION:Esponi ${fr.join(' + ')}`,
      'END:VALARM',
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
