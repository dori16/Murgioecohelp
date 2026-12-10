import { RIFIUTOLOGO, WASTE_GUIDE, type Fraction } from '../data/index.ts';
import { normalize } from './streets.ts';

export interface WasteHit {
  name: string;
  fraction: Fraction;
  /** indicazione ufficiale ARO TA2 o regola estesa */
  how: string;
  emoji?: string;
  source: 'guida' | 'aro';
}

const STOP = new Set(
  'dove va vanno butto buttare conferisco conferire getta gettare nel nella nello nei negli nelle del della dello dei degli delle il lo la gli le un uno una di da in con su per tra fra che cosa si come'.split(' ')
);

const ITEMS: (WasteHit & { n: string; k: string })[] = [
  ...WASTE_GUIDE.map((g) => ({
    name: g.name, fraction: g.fraction, how: g.rule, emoji: g.emoji, source: 'guida' as const,
    n: normalize(g.name), k: normalize(g.keywords)
  })),
  ...RIFIUTOLOGO.map((r) => ({
    name: r.name, fraction: r.cat, how: r.official, source: 'aro' as const,
    n: normalize(r.name), k: normalize(r.official)
  }))
];

export function searchWaste(query: string, limit = 30): WasteHit[] {
  const q = normalize(query);
  if (!q) return [];
  const tokens = q.split(' ').filter((t) => t.length > 2 && !STOP.has(t));
  const scored: { h: WasteHit; s: number }[] = [];
  for (const it of ITEMS) {
    let s = 0;
    if (it.n === q) s += 100;
    else if (it.n.startsWith(q)) s += 75;
    else if (it.n.includes(q)) s += 60;
    else if (it.k.includes(q)) s += 40;
    let matched = 0;
    for (const t of tokens) {
      const stem = t.length > 4 ? t.slice(0, -1) : t; // bottiglia/bottiglie
      if (it.n.includes(stem)) { s += 25; matched++; }
      else if (it.k.includes(stem)) { s += 12; matched++; }
    }
    if (tokens.length && matched === tokens.length) s += 20;
    if (s > 0) scored.push({ h: it, s: s + (it.source === 'aro' ? 2 : 0) });
  }
  const seen = new Set<string>();
  return scored
    .sort((a, b) => b.s - a.s)
    .map((x) => x.h)
    .filter((h) => {
      const key = normalize(h.name);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
}

export function byFraction(f: Fraction): WasteHit[] {
  return ITEMS.filter((i) => i.fraction === f && i.source === 'aro').sort((a, b) => a.name.localeCompare(b.name, 'it'));
}

export type Intent = 'riuso' | 'ingombranti' | null;
export function detectIntent(q: string): Intent {
  const n = normalize(q);
  if (/\b(riuso|ortolini|regalare|regalo)\b/.test(n)) return 'riuso';
  if (/\b(ingombrant|materass|divan|mobil|armadi)/.test(n)) return 'ingombranti';
  return null;
}
