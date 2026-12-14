/**
 * EcoAlert — modello condiviso da app, service worker e server.
 *
 * Regola cardine (pacchetto tecnico, 01 §3): solo un avviso `published` con
 * `parkingBan: 'confirmed'` può generare una notifica che invita a spostare l'auto.
 * Lavaggio/spazzamento senza divieto confermato restano informazioni di servizio.
 */
import { ZONES } from '../data/index.ts';
import { getLang } from './i18n.ts';

export const TZ = 'Europe/Rome';

// ---------------------------------------------------------------- categorie e stati

export const CATEGORIES = [
  'street_washing',
  'street_sweeping',
  'market',
  'festival',
  'procession',
  'roadworks',
  'other_temporary_ban'
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_META: Record<Category, { label: string; short: string; color: string; reason: string }> = {
  street_washing: { label: 'Lavaggio strade', short: 'Lavaggio', color: '#0a84ff', reason: 'lavaggio strade' },
  street_sweeping: { label: 'Spazzamento strade', short: 'Spazzamento', color: '#5ac8fa', reason: 'spazzamento strade' },
  market: { label: 'Mercati', short: 'Mercato', color: '#ff9f0a', reason: 'mercato' },
  festival: { label: 'Sagre e manifestazioni', short: 'Manifestazione', color: '#bf5af2', reason: 'sagra o manifestazione' },
  procession: { label: 'Processioni e cortei', short: 'Processione', color: '#ac8e68', reason: 'processione o corteo' },
  roadworks: { label: 'Lavori stradali', short: 'Lavori', color: '#ff453a', reason: 'lavori stradali' },
  other_temporary_ban: { label: 'Altri divieti temporanei', short: 'Divieto', color: '#8e8e93', reason: 'divieto temporaneo' }
};

/** Categorie seguite di default (01 §4 / schema.sql): lo spazzamento si attiva a scelta. */
export const DEFAULT_CATEGORIES: Category[] = CATEGORIES.filter((c) => c !== 'street_sweeping');

export type ParkingBan = 'confirmed' | 'not_confirmed' | 'not_applicable';
export const PARKING_BAN_LABEL: Record<ParkingBan, string> = {
  confirmed: 'Divieto di sosta confermato',
  not_confirmed: 'Divieto di sosta non confermato',
  not_applicable: 'Solo informativo'
};

export type EventStatus = 'draft' | 'needs_review' | 'verified' | 'published' | 'cancelled' | 'rejected' | 'expired';
export const STATUS_LABEL: Record<EventStatus, string> = {
  draft: 'Bozza',
  needs_review: 'Da verificare',
  verified: 'Verificato',
  published: 'Pubblicato',
  cancelled: 'Annullato',
  rejected: 'Respinto',
  expired: 'Scaduto'
};

export type SourceType = 'municipality' | 'operator' | 'official_notice' | 'open_data' | 'manual' | 'other';
export const SOURCE_TYPE_LABEL: Record<SourceType, string> = {
  municipality: 'Comune',
  operator: 'Gestore (GIAL)',
  official_notice: 'Ordinanza / atto ufficiale',
  open_data: 'Open data',
  manual: 'Inserimento manuale',
  other: 'Altro'
};

/** Anticipi ammessi in minuti: 48 h, 24 h, 2 h. */
export const ADVANCES = [2880, 1440, 120] as const;
export const DEFAULT_ADVANCES = [1440, 120];
export const ADVANCE_LABEL: Record<number, string> = { 2880: '48 ore prima', 1440: '24 ore prima', 120: '2 ore prima' };

export type Role = 'admin' | 'editor' | 'reviewer' | 'viewer';
export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Amministratore',
  editor: 'Redattore',
  reviewer: 'Revisore',
  viewer: 'Sola lettura'
};

// ---------------------------------------------------------------- modelli

export interface Source {
  id: string;
  name: string;
  type: SourceType;
  url?: string;
  contactEmail?: string;
  reuseTerms?: string;
  checkedAt?: string;
  active: boolean;
  notes?: string;
  createdAt: string;
}

export interface EventArea {
  areaId: string;
  /** tratto: "da civico a civico", incrocio o descrizione */
  segment?: string;
}

export interface AlertEvent {
  id: string;
  title: string;
  description?: string;
  category: Category;
  /** ISO 8601 con offset */
  startsAt: string;
  endsAt: string;
  parkingBan: ParkingBan;
  parkingBanDetails?: string;
  /** null = la fonte non lo dice */
  removalEnforced: boolean | null;
  sourceId: string;
  sourceUrl?: string;
  sourceReference?: string;
  sourcePublishedAt?: string;
  areas: EventArea[];
  status: EventStatus;
  version: number;
  createdBy: string;
  updatedBy: string;
  verifiedBy?: string;
  verifiedAt?: string;
  publishedAt?: string;
  cancelledAt?: string;
  cancelReason?: string;
  createdAt: string;
  updatedAt: string;
}

/** Vista pubblica di un avviso (nessun dato sugli operatori). */
export type PublicEvent = Omit<AlertEvent, 'createdBy' | 'updatedBy' | 'verifiedBy'> & {
  source: Pick<Source, 'name' | 'type' | 'url'> | null;
};

// ---------------------------------------------------------------- aree

export type AreaType = 'street' | 'district' | 'contrada' | 'sector' | 'market_area' | 'other';
export const AREA_TYPE_LABEL: Record<AreaType, string> = {
  street: 'Via',
  district: 'Quartiere',
  contrada: 'Contrada',
  sector: 'Settore',
  market_area: 'Area mercatale',
  other: 'Area'
};

export interface Area {
  id: string;
  name: string;
  type: AreaType;
  parentId?: string;
  aliases?: string[];
}

/** Tutto il territorio comunale: per ordinanze che riguardano l'intera città. */
export const CITYWIDE_ID = 'mf:tutto';

export function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const slug = (s: string) => norm(s).replace(/ /g, '-').slice(0, 80);
const STRIP = /^(via|viale|vico|corso|piazza|piazzale|largo|contrada|c da|cda|strada|str|traversa|zona)\s+/;

/** Catalogo di base: quartieri di raccolta, vie del centro urbano e contrade dell'agro (stradario GIAL). */
export const BASE_AREAS: Area[] = (() => {
  const out: Area[] = [{ id: CITYWIDE_ID, name: 'Tutto il territorio comunale', type: 'other' }];
  const seen = new Set<string>();
  for (const z of ZONES) {
    const district = `q:${z.id}`;
    const agro = z.id.startsWith('a_');
    out.push({ id: district, name: agro ? `${z.name} (contrade)` : `Quartiere ${z.name}`, type: 'district' });
    for (const s of z.streets) {
      if (/^tutte le vie/i.test(s)) continue;
      const id = `${z.id}:${slug(s)}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ id, name: s, type: agro ? 'contrada' : 'street', parentId: district });
    }
  }
  return out;
})();

export function areaIndex(areas: Area[]): Map<string, Area> {
  return new Map(areas.map((a) => [a.id, a]));
}

export function searchAreas(areas: Area[], q: string, limit = 30): Area[] {
  const nq = norm(q);
  if (!nq) return [];
  const sq = nq.replace(STRIP, '');
  const scored: { a: Area; s: number }[] = [];
  for (const a of areas) {
    const names = [a.name, ...(a.aliases ?? [])].map(norm);
    let s = 0;
    for (const n of names) {
      const ns = n.replace(STRIP, '');
      if (n === nq || ns === sq) s = Math.max(s, 100);
      else if (ns.startsWith(sq) || n.startsWith(nq)) s = Math.max(s, 70);
      else if (ns.split(' ').some((w) => w.startsWith(sq))) s = Math.max(s, 50);
      else if (n.includes(sq)) s = Math.max(s, 30);
    }
    if (s) scored.push({ a, s: s + (a.type === 'district' ? 1 : 0) });
  }
  return scored.sort((x, y) => y.s - x.s || x.a.name.localeCompare(y.a.name, 'it')).slice(0, limit).map((x) => x.a);
}

/** Trova un'area per codice, nome o alias (usato dall'import CSV). */
export function resolveArea(areas: Area[], ref: string): Area | undefined {
  const r = ref.trim();
  if (!r) return undefined;
  const byId = areas.find((a) => a.id === r);
  if (byId) return byId;
  const n = norm(r);
  return areas.find((a) => norm(a.name) === n || (a.aliases ?? []).some((x) => norm(x) === n));
}

// ---------------------------------------------------------------- abbinamento (01 §6)

/**
 * L'utente è interessato se segue esattamente un'area dell'avviso, oppure se segue una via/contrada
 * il cui quartiere è indicato per intero nell'avviso. Chi segue un quartiere NON riceve gli avvisi
 * delle singole vie: per quelle va seguita la via (nessun raggio, nessuna vicinanza presunta).
 */
export function eventTouches(event: Pick<AlertEvent, 'areas'>, followed: string[], index: Map<string, Area>): boolean {
  const ids = new Set(event.areas.map((a) => a.areaId));
  if (ids.has(CITYWIDE_ID)) return followed.length > 0;
  return followed.some((id) => ids.has(id) || (index.get(id)?.parentId ? ids.has(index.get(id)!.parentId!) : false));
}

export interface FollowProfile {
  enabled: boolean;
  areas: string[];
  categories: string[];
  advances: number[];
}

export function shouldNotify(p: FollowProfile, e: AlertEvent, index: Map<string, Area>): boolean {
  if (!p.enabled) return false;
  if (e.status !== 'published') return false;
  if (e.parkingBan !== 'confirmed') return false;
  if (!p.categories.includes(e.category)) return false;
  return eventTouches(e, p.areas, index);
}

export function scheduledInstant(startsAt: string, advanceMinutes: number): Date {
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) throw new Error('startsAt non è una data ISO valida');
  return new Date(start.getTime() - advanceMinutes * 60_000);
}

export function idempotencyKey(eventId: string, version: number, followerId: string, slot: number | string): string {
  return [eventId, version, followerId, slot].join(':');
}

// ---------------------------------------------------------------- fuso Europe/Rome

function offsetMinutes(instant: number, tz = TZ): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).formatToParts(new Date(instant)).map((x) => [x.type, x.value])
  );
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - Math.floor(instant / 1000) * 1000) / 60_000);
}

/** "2026-12-20T06:00" (ora di Roma) → "2026-12-20T06:00:00+01:00" */
export function romeLocalToIso(local: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!m) throw new Error(`data non valida: ${local}`);
  const naive = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let off = offsetMinutes(naive);
  off = offsetMinutes(naive - off * 60_000);
  const sign = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00${sign}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}

/** ISO → "2026-12-20T06:00" in ora di Roma (per i campi datetime-local). */
export function isoToRomeLocal(iso: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
    }).formatToParts(new Date(iso)).map((x) => [x.type, x.value])
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Accetta ISO con offset, oppure data/ora locale senza offset (interpretata come Europe/Rome). */
export function parseWhen(s: string): string {
  const t = s.trim();
  if (/[zZ]|[+-]\d\d:?\d\d$/.test(t)) {
    const d = new Date(t);
    if (Number.isNaN(d.getTime())) throw new Error(`data non valida: ${s}`);
    return d.toISOString();
  }
  return new Date(romeLocalToIso(t.replace(' ', 'T'))).toISOString();
}

// formattatori per lingua (sul server e nel service worker la lingua è sempre l'italiano)
const fmtCache = new Map<string, Intl.DateTimeFormat>();
const fmt = (kind: 'day' | 'time' | 'full') => {
  const key = kind + getLang();
  if (!fmtCache.has(key)) {
    const loc = getLang() === 'en' ? 'en-GB' : getLang() === 'de' ? 'de-DE' : 'it-IT';
    const o: Intl.DateTimeFormatOptions =
      kind === 'day' ? { weekday: 'long', day: 'numeric', month: 'long' }
      : kind === 'time' ? { hour: '2-digit', minute: '2-digit' }
      : { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' };
    fmtCache.set(key, new Intl.DateTimeFormat(loc, { timeZone: TZ, ...o }));
  }
  return fmtCache.get(key)!;
};

const romeDate = (d: Date) => isoToRomeLocal(d.toISOString()).slice(0, 10);

export function formatDay(iso: string): string {
  return fmt('day').format(new Date(iso));
}
export function formatTime(iso: string): string {
  return fmt('time').format(new Date(iso));
}
export function formatStamp(iso: string): string {
  return fmt('full').format(new Date(iso));
}

/** "sabato 20 dicembre, 06:00–12:00" oppure su più giorni "dal … al …" — sempre con la data esplicita. */
export function formatSpan(startsAt: string, endsAt: string): string {
  const s = new Date(startsAt);
  const e = new Date(endsAt);
  if (romeDate(s) === romeDate(e)) return `${formatDay(startsAt)}, ${formatTime(startsAt)}–${formatTime(endsAt)}`;
  if (getLang() === 'de') return `vom ${formatDay(startsAt)}, ${formatTime(startsAt)} Uhr, bis ${formatDay(endsAt)}, ${formatTime(endsAt)} Uhr`;
  return getLang() === 'en'
    ? `from ${formatDay(startsAt)} ${formatTime(startsAt)} to ${formatDay(endsAt)} ${formatTime(endsAt)}`
    : `dal ${formatDay(startsAt)} ore ${formatTime(startsAt)} al ${formatDay(endsAt)} ore ${formatTime(endsAt)}`;
}

/** Testo della notifica (01 §8): niente "domani", data sempre esplicita in Europe/Rome. */
export function pushText(
  e: AlertEvent,
  index: Map<string, Area>,
  kind: 'reminder' | 'late' | 'updated' | 'cancelled'
): { title: string; body: string } {
  const where = e.areas
    .map((a) => `${index.get(a.areaId)?.name ?? a.areaId}${a.segment ? ` (${a.segment})` : ''}`)
    .slice(0, 2)
    .join(', ') + (e.areas.length > 2 ? ` e altre ${e.areas.length - 2}` : '');
  const when = formatSpan(e.startsAt, e.endsAt);
  const reason = CATEGORY_META[e.category].reason;
  if (kind === 'cancelled')
    return { title: 'EcoAlert – Avviso annullato', body: `Annullato il divieto di sosta in ${where} previsto ${when}.` };
  const title =
    kind === 'updated' ? 'EcoAlert – Avviso aggiornato'
    : kind === 'late' ? 'EcoAlert – Nuovo divieto di sosta'
    : 'EcoAlert – Divieto di sosta';
  return { title, body: `${where}: ${when}. Motivo: ${reason}. Apri per la fonte ufficiale.` };
}

// ---------------------------------------------------------------- validazione condivisa

export interface EventInput {
  title: string;
  description?: string;
  category: Category;
  startsAt: string;
  endsAt: string;
  parkingBan: ParkingBan;
  parkingBanDetails?: string;
  removalEnforced: boolean | null;
  sourceId: string;
  sourceUrl?: string;
  sourceReference?: string;
  sourcePublishedAt?: string;
  areas: EventArea[];
}

/** Problemi che impediscono di mandare l'avviso in verifica (05: "dati incompleti restano in bozza"). */
export function reviewBlockers(e: Partial<EventInput>, index: Map<string, Area>): string[] {
  const out: string[] = [];
  if (!e.title?.trim()) out.push('Manca il titolo');
  if (!e.category || !CATEGORIES.includes(e.category)) out.push('Categoria non valida');
  if (!e.startsAt || !e.endsAt) out.push('Mancano data e ora di inizio/fine');
  else if (new Date(e.endsAt) <= new Date(e.startsAt)) out.push('La fine deve essere dopo l’inizio');
  if (!e.areas?.length) out.push('Indica almeno una via, contrada o quartiere');
  else if (e.areas.some((a) => !index.has(a.areaId))) out.push('Una delle aree non esiste nel catalogo');
  if (!e.sourceId) out.push('Collega una fonte');
  if (e.parkingBan === 'confirmed' && !e.sourceUrl?.trim() && !e.sourceReference?.trim())
    out.push('Un divieto confermato richiede il link all’atto o gli estremi dell’ordinanza');
  return out;
}
