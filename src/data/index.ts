import zonesJson from './zones.json';
import agroJson from './agro-dates.json';
import rifiutologoJson from './rifiutologo.json';
import guideJson from './waste-guide.json';
import quizJson from './quiz.json';
import levelsJson from './levels.json';

export type Fraction =
  | 'Organico'
  | 'Carta e Cartone'
  | 'Plastica e Metalli'
  | 'Vetro'
  | 'Non Riciclabile'
  | 'CCR / Raccolta Dedicata';

export const COLLECTED_FRACTIONS: Fraction[] = [
  'Organico',
  'Carta e Cartone',
  'Plastica e Metalli',
  'Vetro',
  'Non Riciclabile'
];

export interface Zone {
  id: string;
  type: 'urbano' | 'agro';
  name: string;
  subtitle: string;
  note: string;
  biweekly?: boolean;
  /** chiave = giorno della settimana (0 = domenica) */
  schedule: Record<string, string[]>;
  streets: string[];
}

export interface RifiutologoEntry {
  name: string;
  cat: Fraction;
  official: string;
}

export interface GuideEntry {
  name: string;
  keywords: string;
  fraction: Fraction;
  rule: string;
  emoji: string;
}

export interface QuizItem {
  emoji: string;
  name: string;
  sub: string;
  answer: Fraction;
  tip: string;
}

export interface LevelDef {
  name: string;
  worldWidth: number;
  skyTop: string;
  skyBottom: string;
  groundColor: string;
  earthColor: string;
  trulliX: number[];
  pits: { x: number; w: number }[];
  platforms: { x: number; y: number; w: number; h: number; type: 'stone' | 'wood' | string }[];
  qBlocks: { x: number; y: number; hit: boolean; tipIdx: number }[];
  trash: { x: number; y: number; emoji: string; label: string }[];
  enemies: { x: number; minX: number; maxX: number; vx: number; alive: boolean }[];
  flagX: number;
}

export const ZONES = zonesJson as Zone[];
export const ZONE_BY_ID: Record<string, Zone> = Object.fromEntries(ZONES.map((z) => [z.id, z]));
export const AGRO_DATES = agroJson as Record<string, Record<string, Fraction[]>>;
export const RIFIUTOLOGO = rifiutologoJson as RifiutologoEntry[];
export const WASTE_GUIDE = guideJson as GuideEntry[];
export const QUIZ_ITEMS = quizJson as QuizItem[];
export const LEVELS = levelsJson as LevelDef[];

export const DEFAULT_ZONE_ID = 'u_centro';

export interface FractionMeta {
  short: string;
  bin: string;
  /** colore pieno (badge) */
  color: string;
  /** colore testo sopra il badge */
  ink: string;
  glyph: string;
}

/** Colori reali dei mastelli GIAL, leggermente tarati per stare bene sul vetro. */
export const FRACTION_META: Record<Fraction, FractionMeta> = {
  Organico: { short: 'Organico', bin: 'Mastello marrone · sacchetti compostabili', color: '#8a5a2b', ink: '#fff', glyph: '🍂' },
  'Carta e Cartone': { short: 'Carta', bin: 'Mastello blu', color: '#1f6feb', ink: '#fff', glyph: '📦' },
  'Plastica e Metalli': { short: 'Plastica', bin: 'Mastello o sacco giallo', color: '#f2c200', ink: '#3a2c00', glyph: '🧴' },
  Vetro: { short: 'Vetro', bin: 'Mastello verde', color: '#1f9d55', ink: '#fff', glyph: '🫙' },
  'Non Riciclabile': { short: 'Secco', bin: 'Mastello grigio', color: '#6b7280', ink: '#fff', glyph: '🗑️' },
  'CCR / Raccolta Dedicata': { short: 'CCR', bin: 'Centro Comunale di Raccolta o ritiro dedicato', color: '#0b2545', ink: '#fff', glyph: '🏭' }
};

export const CONTACTS = {
  canWhatsapp: '393518720538',
  canPhone: '+393518720538',
  canPhoneLabel: '351 872 0538',
  policeOps: '0804805120',
  policeOpsLabel: '080 480 5120',
  policeHq: '0804836112',
  policeHqLabel: '080 483 6112',
  gialGreen: '800150078',
  gialGreenLabel: '800 150 078',
  gialMobile: '0802223245',
  gialMobileLabel: '080 222 3245'
} as const;

export const LINKS = {
  canFacebook: 'https://www.facebook.com/p/Corpo-Ambientale-Nazionale-Martina-Franca-61581734535168/',
  canInstagram: 'https://www.instagram.com/c.a.n.martinafranca/',
  canSite: 'https://corpoambientalenazionale.it/',
  riuso: 'https://riuso.arotaranto2.it',
  gial: 'https://gialambiente.it/comune-di-martina-franca/',
  gialCalendarPdf: 'https://gialambiente.it/comune-di-martina-franca/',
  gialAgroMapPdf: 'https://gialambiente.it/wp-content/uploads/2025/12/mappa-martina-franca-agro.pdf',
  comune: 'https://www.comune.martinafranca.ta.it/Servizi/Servizio-di-Igiene-Urbana',
  ccrMaps: 'https://www.google.com/maps/search/?api=1&query=CCR+Ortolini+Strada+Padre+Bonaventura+Martina+Franca',
  ccrIndustrialeMaps: 'https://www.google.com/maps/search/?api=1&query=Via+G.+Marraffa+21+Martina+Franca'
} as const;

export function whatsappLink(text: string): string {
  return `https://wa.me/${CONTACTS.canWhatsapp}?text=${encodeURIComponent(text)}`;
}

/** Calendario ufficiale GIAL di ogni zona (marzo 2026, validi dal 2026). */
const G = 'https://gialambiente.it/wp-content/uploads/2026/03/';
export const ZONE_PDF: Record<string, string> = {
  u_centro: G + 'Utz-Dom-Centro-Storico-Extramurale.pdf',
  u_carmine: G + 'Utz-Dom-Carmine-Palombelle.pdf',
  u_stazione: G + 'Utz-Dom-Stazione-SanPaolo.pdf',
  u_mercato: G + 'Utz-Dom-Mercato.pdf',
  u_montetullio: G + 'Utz-Dom-Montetullio-Sanita.pdf',
  u_paolotti: G + 'Utz-Dom-Paolotti-Ospedale.pdf',
  u_fabbricarossa: G + 'Utz-Dom-Fabbrica_Rossa.pdf',
  a_agro1: G + 'calendari-agro1-1.pdf',
  a_agro2: G + 'calendari-agro2-1.pdf',
  a_agro3: G + 'calendari-agro3-1.pdf'
};
