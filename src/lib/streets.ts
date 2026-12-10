import { ZONES, type Zone } from '../data/index.ts';

export interface StreetHit {
  street: string;
  zone: Zone;
}

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PREFIX = /^(via|viale|vico|corso|piazza|piazzale|largo|contrada|c da|cda|strada|str|traversa|zona)\s+/;

function strip(s: string): string {
  return normalize(s).replace(PREFIX, '');
}

const INDEX: (StreetHit & { n: string; s: string })[] = ZONES.flatMap((zone) =>
  zone.streets.map((street) => ({ street, zone, n: normalize(street), s: strip(street) }))
).sort((a, b) => a.street.localeCompare(b.street, 'it'));

export function searchStreets(q: string, limit = 40): StreetHit[] {
  const nq = normalize(q);
  if (!nq) return [];
  const sq = strip(q);
  const scored: { h: StreetHit; score: number }[] = [];
  for (const it of INDEX) {
    let score = 0;
    if (it.n === nq || it.s === sq) score = 100;
    else if (it.s.startsWith(sq) || it.n.startsWith(nq)) score = 70;
    else if (it.s.split(' ').some((w) => w.startsWith(sq))) score = 50;
    else if (it.n.includes(sq)) score = 30;
    if (score) scored.push({ h: { street: it.street, zone: it.zone }, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.h);
}

/** Stima grossolana della zona dalle coordinate (stessa logica del sito originale). */
export function zoneFromCoords(lat: number, lon: number): string {
  const dist = Math.hypot(lat - 40.7045, lon - 17.3355);
  if (dist > 0.032) {
    if (lon < 17.325) return 'a_agro1';
    if (lat >= 40.705) return 'a_agro2';
    return 'a_agro3';
  }
  if (lon < 17.33) return 'u_carmine';
  if (lat > 40.71) return 'u_montetullio';
  if (lat < 40.699) return 'u_mercato';
  return 'u_stazione';
}
