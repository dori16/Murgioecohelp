/**
 * EcoAlert lato server: avvisi verificati sui divieti temporanei di sosta.
 *
 * Archivio:   server/data/ecoalert.json   (avvisi, fonti, aree aggiunte, iscritti, invii, audit)
 * Operatori:  server/data/ecoalert-users.json (solo hash dei token) — vedi `npm run ecoalert:user`
 *
 * Flusso: draft → needs_review → verified → published → expired  (oppure cancelled / rejected).
 * Le notifiche partono solo per avvisi pubblicati con divieto confermato, una volta per
 * evento/versione/iscritto/anticipo (chiave idempotente), con fuso Europe/Rome.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type http from 'node:http';
import { clientIp } from './client-ip.ts';
import {
  ADVANCES, BASE_AREAS, CATEGORIES, DEFAULT_ADVANCES, DEFAULT_CATEGORIES,
  areaIndex, eventTouches, idempotencyKey, parseWhen, pushText, resolveArea, reviewBlockers, scheduledInstant, shouldNotify,
  type AlertEvent, type Area, type AreaType, type Category, type EventInput, type EventStatus, type ParkingBan,
  type PublicEvent, type Role, type Source, type SourceType
} from '../src/lib/ecoalert.ts';

type PushSub = { endpoint: string; keys: { p256dh: string; auth: string } };
export type SendPush = (sub: PushSub, payload: string, ttl: number) => Promise<void>;

interface Follower {
  id: string;
  keyHash: string;
  subscription?: PushSub;
  enabled: boolean;
  areas: string[];
  categories: Category[];
  advances: number[];
  createdAt: string;
  updatedAt: string;
  disabledAt?: string;
}

interface Audit {
  id: string;
  at: string;
  actor: string;
  action: string;
  entity: 'event' | 'source' | 'area' | 'import' | 'user';
  entityId?: string;
  before?: unknown;
  after?: unknown;
}

interface Store {
  events: AlertEvent[];
  sources: Source[];
  extraAreas: Area[];
  followers: Record<string, Follower>;
  /** idempotency key → esito */
  sent: Record<string, { at: string; ok: boolean; error?: string }>;
  audit: Audit[];
}

interface Operator { name: string; role: Role; tokenHash: string; createdAt: string }

const ROLE_CAN = {
  edit: ['admin', 'editor', 'reviewer'],
  review: ['admin', 'reviewer'],
  manage: ['admin'],
  read: ['admin', 'editor', 'reviewer', 'viewer']
} satisfies Record<string, Role[]>;

const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const clean = (v: unknown, max = 2000) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined) || undefined;

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function createEcoAlert(opts: { dataDir: string; send: SendPush; dryRun?: boolean }) {
  const FILE = path.join(opts.dataDir, 'ecoalert.json');
  const USERS = path.join(opts.dataDir, 'ecoalert-users.json');

  const db: Store = {
    events: [], sources: [], extraAreas: [], followers: {}, sent: {}, audit: [],
    ...(fs.existsSync(FILE) ? (JSON.parse(fs.readFileSync(FILE, 'utf8')) as Partial<Store>) : {})
  };
  if (!db.sources.length) {
    db.sources.push(
      { id: uid(), name: 'Comune di Martina Franca – Albo Pretorio / ordinanze', type: 'official_notice', url: 'https://www.comune.martinafranca.ta.it/', active: true, createdAt: now() },
      { id: uid(), name: 'Comune di Martina Franca – Servizio di Igiene Urbana', type: 'municipality', url: 'https://www.comune.martinafranca.ta.it/Servizi/Servizio-di-Igiene-Urbana', active: true, createdAt: now() },
      { id: uid(), name: 'GIAL Ambiente – Martina Franca', type: 'operator', url: 'https://gialambiente.it/comune-di-martina-franca/', contactEmail: 'info@gialambiente.it', active: true, createdAt: now() }
    );
  }
  let dirty = false;
  const save = () => {
    const tmp = `${FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 1), { mode: 0o600 });
    fs.renameSync(tmp, FILE);
    dirty = false;
  };
  save();

  // ---------------------------------------------------------------- operatori

  const readUsers = (): Operator[] => (fs.existsSync(USERS) ? JSON.parse(fs.readFileSync(USERS, 'utf8')) : []);
  if (!readUsers().length) {
    const token = crypto.randomBytes(24).toString('base64url');
    fs.writeFileSync(USERS, JSON.stringify([{ name: 'admin', role: 'admin', tokenHash: sha(token), createdAt: now() }], null, 2), { mode: 0o600 });
    const tokenFile = path.join(opts.dataDir, 'ECOALERT_PRIMO_ACCESSO.txt');
    fs.writeFileSync(tokenFile, `Token amministratore EcoAlert (utente "admin"):\n${token}\n\nAccedi da /admin, poi crea gli altri operatori con: npm run ecoalert:user -- add <nome> <ruolo>\nCancella questo file dopo averlo salvato in un posto sicuro.\n`, { mode: 0o600 });
    console.log(`[ecoalert] creato l'operatore "admin": il token di primo accesso è in ${tokenFile}`);
  }

  const failures = new Map<string, { n: number; until: number }>();
  function authenticate(req: http.IncomingMessage): Operator {
    const ip = clientIp(req);
    const f = failures.get(ip);
    if (f && f.until > Date.now()) throw new HttpError(429, 'Troppi tentativi: riprova tra qualche minuto');
    const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
    const op = token ? readUsers().find((u) => crypto.timingSafeEqual(Buffer.from(u.tokenHash), Buffer.from(sha(token)))) : undefined;
    if (!op) {
      const n = (f?.n ?? 0) + 1;
      failures.set(ip, { n, until: n >= 5 ? Date.now() + 10 * 60_000 : 0 });
      throw new HttpError(401, 'Accesso non autorizzato');
    }
    failures.delete(ip);
    return op;
  }
  function need(op: Operator, can: keyof typeof ROLE_CAN) {
    if (!(ROLE_CAN[can] as Role[]).includes(op.role)) throw new HttpError(403, `Il ruolo ${op.role} non può eseguire questa operazione`);
  }

  function audit(actor: string, action: string, entity: Audit['entity'], entityId?: string, before?: unknown, after?: unknown) {
    db.audit.push({ id: uid(), at: now(), actor, action, entity, entityId, before, after });
    if (db.audit.length > 5000) db.audit.splice(0, db.audit.length - 5000);
  }

  // ---------------------------------------------------------------- aree

  const allAreas = () => [...BASE_AREAS, ...db.extraAreas];
  const index = () => areaIndex(allAreas());

  // ---------------------------------------------------------------- avvisi

  const sourceOf = (id: string) => db.sources.find((s) => s.id === id);

  function toPublic(e: AlertEvent): PublicEvent {
    const { createdBy: _c, updatedBy: _u, verifiedBy: _v, ...rest } = e;
    const s = sourceOf(e.sourceId);
    return { ...rest, source: s ? { name: s.name, type: s.type, url: s.url } : null };
  }

  function parseInput(b: Record<string, unknown>, partial: Partial<AlertEvent> = {}): EventInput {
    const category = (b.category ?? partial.category) as Category;
    if (!CATEGORIES.includes(category)) throw new HttpError(400, 'Categoria non valida');
    const parkingBan = (b.parkingBan ?? partial.parkingBan ?? 'not_confirmed') as ParkingBan;
    if (!['confirmed', 'not_confirmed', 'not_applicable'].includes(parkingBan)) throw new HttpError(400, 'Stato del divieto non valido');
    const when = (v: unknown, fallback?: string) => {
      if (typeof v !== 'string' || !v.trim()) return fallback ?? '';
      try { return parseWhen(v); } catch (err) { throw new HttpError(400, (err as Error).message); }
    };
    const areas = Array.isArray(b.areas)
      ? (b.areas as unknown[]).slice(0, 60).map((a) => {
          const o = a as Record<string, unknown>;
          return { areaId: String(o.areaId ?? ''), segment: clean(o.segment, 300) };
        }).filter((a) => a.areaId)
      : partial.areas ?? [];
    const removal = b.removalEnforced === undefined ? partial.removalEnforced ?? null : b.removalEnforced === null ? null : Boolean(b.removalEnforced);
    return {
      title: clean(b.title, 200) ?? partial.title ?? '',
      description: b.description !== undefined ? clean(b.description) : partial.description,
      category,
      startsAt: when(b.startsAt, partial.startsAt),
      endsAt: when(b.endsAt, partial.endsAt),
      parkingBan,
      parkingBanDetails: b.parkingBanDetails !== undefined ? clean(b.parkingBanDetails, 1000) : partial.parkingBanDetails,
      removalEnforced: removal,
      sourceId: (clean(b.sourceId, 80) ?? partial.sourceId ?? ''),
      sourceUrl: b.sourceUrl !== undefined ? clean(b.sourceUrl, 1000) : partial.sourceUrl,
      sourceReference: b.sourceReference !== undefined ? clean(b.sourceReference, 300) : partial.sourceReference,
      sourcePublishedAt: b.sourcePublishedAt !== undefined ? (clean(b.sourcePublishedAt) ? when(b.sourcePublishedAt) : undefined) : partial.sourcePublishedAt,
      areas
    };
  }

  function validateUrl(u?: string) {
    if (u && !/^https?:\/\/[^\s]+$/i.test(u)) throw new HttpError(400, 'Il link alla fonte deve iniziare con http:// o https://');
  }

  function getEvent(id: string): AlertEvent {
    const e = db.events.find((x) => x.id === id);
    if (!e) throw new HttpError(404, 'Avviso non trovato');
    return e;
  }

  function transition(op: Operator, e: AlertEvent, action: string, body: Record<string, unknown>) {
    const before = structuredClone(e);
    const idx = index();
    switch (action) {
      case 'submit': {
        need(op, 'edit');
        if (!['draft', 'rejected'].includes(e.status)) throw new HttpError(409, 'Solo una bozza può essere mandata in verifica');
        const blockers = reviewBlockers(e, idx);
        if (blockers.length) throw new HttpError(422, blockers.join(' · '));
        e.status = 'needs_review';
        break;
      }
      case 'verify': {
        need(op, 'review');
        if (e.status !== 'needs_review') throw new HttpError(409, 'Si verifica solo un avviso “da verificare”');
        const blockers = reviewBlockers(e, idx);
        if (blockers.length) throw new HttpError(422, blockers.join(' · '));
        const checklist = body.checklist as Record<string, boolean> | undefined;
        if (!checklist || Object.values(checklist).length < 6 || Object.values(checklist).some((v) => v !== true))
          throw new HttpError(422, 'Completa la checklist di verifica prima di confermare');
        e.status = 'verified';
        e.verifiedBy = op.name;
        e.verifiedAt = now();
        break;
      }
      case 'publish': {
        need(op, 'review');
        if (e.status !== 'verified' || !e.verifiedAt) throw new HttpError(409, 'Pubblica solo avvisi verificati');
        if (new Date(e.endsAt) <= new Date()) throw new HttpError(409, 'L’avviso è già terminato');
        e.status = 'published';
        e.publishedAt = now();
        break;
      }
      case 'reject': {
        need(op, 'review');
        if (!['needs_review', 'verified'].includes(e.status)) throw new HttpError(409, 'Si respinge solo un avviso in verifica');
        e.status = 'rejected';
        e.cancelReason = clean(body.reason, 500);
        break;
      }
      case 'cancel': {
        need(op, 'review');
        if (!['published', 'verified'].includes(e.status)) throw new HttpError(409, 'Si annulla solo un avviso verificato o pubblicato');
        e.status = 'cancelled';
        e.cancelledAt = now();
        e.cancelReason = clean(body.reason, 500);
        break;
      }
      case 'reopen': {
        need(op, 'edit');
        if (!['rejected', 'needs_review'].includes(e.status)) throw new HttpError(409, 'Operazione non disponibile');
        e.status = 'draft';
        break;
      }
      default:
        throw new HttpError(404, 'Azione sconosciuta');
    }
    e.updatedBy = op.name;
    e.updatedAt = now();
    audit(op.name, action, 'event', e.id, { status: before.status }, { status: e.status, reason: e.cancelReason });
    dirty = true;
  }

  // ---------------------------------------------------------------- import CSV

  function parseCsv(text: string): Record<string, string>[] {
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let q = false;
    const src = text.replace(/^﻿/, '').replace(/\\n$/, '\n');
    const sep = (src.split('\n')[0].match(/;/g)?.length ?? 0) > (src.split('\n')[0].match(/,/g)?.length ?? 0) ? ';' : ',';
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (q) {
        if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && src[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.some((x) => x.trim())) rows.push(row);
        row = [];
      } else cell += c;
    }
    row.push(cell);
    if (row.some((x) => x.trim())) rows.push(row);
    const [head, ...body] = rows;
    if (!head) return [];
    const keys = head.map((h) => h.trim().toLowerCase());
    return body.slice(0, 2000).map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
  }

  function findOrCreateSource(op: Operator, name: string, url?: string, type: SourceType = 'official_notice'): Source {
    const n = name.trim().toLowerCase();
    const found = db.sources.find((s) => s.name.toLowerCase() === n || (url && s.url === url));
    if (found) return found;
    const s: Source = { id: uid(), name: name.trim(), type, url, active: true, createdAt: now() };
    db.sources.push(s);
    audit(op.name, 'create', 'source', s.id, undefined, s);
    return s;
  }

  function importCsv(op: Operator, kind: string, text: string) {
    const rows = parseCsv(text);
    const report: { row: number; ok: boolean; message: string }[] = [];
    if (kind === 'fonti') {
      need(op, 'edit');
      rows.forEach((r, i) => {
        if (!r.name) return report.push({ row: i + 2, ok: false, message: 'manca name' });
        const s = findOrCreateSource(op, r.name, r.url || undefined, (r.source_type as SourceType) || 'other');
        Object.assign(s, {
          contactEmail: r.contact_email || s.contactEmail,
          reuseTerms: r.reuse_terms || s.reuseTerms,
          checkedAt: r.checked_at ? parseWhen(r.checked_at) : s.checkedAt,
          active: r.is_active ? !/^(false|0|no)$/i.test(r.is_active) : s.active,
          notes: r.notes || s.notes
        });
        report.push({ row: i + 2, ok: true, message: s.name });
      });
    } else if (kind === 'aree') {
      need(op, 'manage');
      const types: AreaType[] = ['street', 'district', 'contrada', 'sector', 'market_area', 'other'];
      rows.forEach((r, i) => {
        if (!r.name || !types.includes(r.area_type as AreaType))
          return report.push({ row: i + 2, ok: false, message: 'servono name e area_type valido' });
        const id = r.official_code ? `cod:${r.official_code}` : `x:${crypto.createHash('sha1').update(r.name + r.area_type).digest('hex').slice(0, 12)}`;
        const parent = r.parent_name ? resolveArea(allAreas(), r.parent_name) : undefined;
        if (r.parent_name && !parent) return report.push({ row: i + 2, ok: false, message: `area padre "${r.parent_name}" non trovata` });
        const area: Area = {
          id, name: r.name, type: r.area_type as AreaType, parentId: parent?.id,
          aliases: r.aliases ? r.aliases.split('|').map((x) => x.trim()).filter(Boolean) : undefined
        };
        const at = db.extraAreas.findIndex((a) => a.id === id);
        if (at >= 0) db.extraAreas[at] = area; else db.extraAreas.push(area);
        report.push({ row: i + 2, ok: true, message: `${area.name} (${id})` });
      });
    } else if (kind === 'eventi') {
      need(op, 'edit');
      const areas = allAreas();
      rows.forEach((r, i) => {
        try {
          const areaRefs = (r.area_official_code || '').split('|').map((x) => x.trim()).filter(Boolean);
          const resolved = areaRefs.map((ref) => resolveArea(areas, ref.startsWith('cod:') ? ref : areas.some((a) => a.id === `cod:${ref}`) ? `cod:${ref}` : ref));
          if (!areaRefs.length || resolved.some((a) => !a)) throw new Error(`area non trovata: ${areaRefs.filter((_, k) => !resolved[k]).join(', ') || '(vuota)'}`);
          if (!r.source_name && !r.source_url) throw new Error('ogni riga deve avere una fonte verificabile');
          const src = findOrCreateSource(op, r.source_name || r.source_url, r.source_url || undefined);
          const input = parseInput({
            title: r.title, category: r.category, startsAt: r.starts_at, endsAt: r.ends_at,
            parkingBan: r.parking_ban_status || 'not_confirmed', parkingBanDetails: r.parking_ban_details,
            removalEnforced: r.removal_enforced === '' ? null : /^(true|1|si|sì|yes)$/i.test(r.removal_enforced),
            sourceId: src.id, sourceUrl: r.source_url, sourceReference: r.source_reference,
            sourcePublishedAt: r.source_published_at, description: r.notes,
            areas: resolved.map((a) => ({ areaId: a!.id, segment: r.street_segment_description || undefined }))
          });
          validateUrl(input.sourceUrl);
          const e = newEvent(op, input);
          // le righe importate non si pubblicano mai da sole: complete → da verificare, altrimenti bozza
          if (!reviewBlockers(e, index()).length) e.status = 'needs_review';
          report.push({ row: i + 2, ok: true, message: `${e.title} → ${e.status === 'needs_review' ? 'da verificare' : 'bozza'}` });
        } catch (err) {
          report.push({ row: i + 2, ok: false, message: (err as Error).message });
        }
      });
    } else throw new HttpError(400, 'Tipo di import sconosciuto (eventi, aree, fonti)');
    audit(op.name, `import:${kind}`, 'import', undefined, undefined, { rows: rows.length, ok: report.filter((r) => r.ok).length });
    dirty = true;
    return report;
  }

  function newEvent(op: Operator, input: EventInput): AlertEvent {
    const e: AlertEvent = {
      id: uid(), ...input, status: 'draft', version: 1,
      createdBy: op.name, updatedBy: op.name, createdAt: now(), updatedAt: now()
    };
    if (!e.startsAt || !e.endsAt) throw new HttpError(400, 'Indica inizio e fine');
    if (new Date(e.endsAt) <= new Date(e.startsAt)) throw new HttpError(400, 'La fine deve essere dopo l’inizio');
    db.events.push(e);
    audit(op.name, 'create', 'event', e.id, undefined, e);
    dirty = true;
    return e;
  }

  // ---------------------------------------------------------------- notifiche

  async function deliver(f: Follower, e: AlertEvent, key: string, kind: Parameters<typeof pushText>[2]) {
    const t = pushText(e, index(), kind);
    const payload = JSON.stringify({
      kind: 'ecoalert', title: t.title, body: t.body,
      url: `/?tab=sosta&avviso=${e.id}`, tag: `ecoalert-${e.id}`, eventId: e.id, eventVersion: e.version
    });
    if (!f.subscription || f.disabledAt) return;
    try {
      if (opts.dryRun) console.log(`[ecoalert:dry-run] ${key} → ${t.title} · ${t.body}`);
      else await opts.send(f.subscription, payload, Math.max(600, Math.min(86400, Math.round((new Date(e.startsAt).getTime() - Date.now()) / 1000))));
      db.sent[key] = { at: now(), ok: true };
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode;
      db.sent[key] = { at: now(), ok: false, error: String(code ?? (err as Error).message) };
      if (code === 404 || code === 410) { f.disabledAt = now(); f.subscription = undefined; }
      console.warn('[ecoalert] invio fallito', code ?? err);
    }
    dirty = true;
  }

  let ticking = false;
  async function tick() {
    if (ticking) return;
    ticking = true;
    try {
      const t = Date.now();
      const idx = index();
      for (const e of db.events) {
        if (e.status === 'published' && new Date(e.endsAt).getTime() <= t) {
          e.status = 'expired';
          audit('sistema', 'expire', 'event', e.id);
          dirty = true;
        }
      }
      for (const f of Object.values(db.followers)) {
        if (!f.subscription || f.disabledAt) continue;
        for (const e of db.events) {
          const prior = Object.keys(db.sent).some((k) => k.startsWith(`${e.id}:`) && k.includes(`:${f.id}:`) && db.sent[k].ok);
          // annullamenti e aggiornamenti: solo a chi era già stato avvisato
          if (e.status === 'cancelled' && prior && new Date(e.startsAt).getTime() > t - 3600_000) {
            const key = idempotencyKey(e.id, e.version, f.id, 'cancelled');
            if (!db.sent[key]) await deliver(f, e, key, 'cancelled');
            continue;
          }
          if (!shouldNotify(f, e, idx)) {
            // modificato in modo che non lo riguardi più (via tolta, divieto revocato…): avvisa una volta
            const key = idempotencyKey(e.id, e.version, f.id, 'updated');
            if (prior && e.status === 'published' && e.version > 1 && !db.sent[key] && new Date(e.endsAt).getTime() > t) await deliver(f, e, key, 'updated');
            continue;
          }
          const start = new Date(e.startsAt).getTime();
          const end = new Date(e.endsAt).getTime();
          if (t >= end) continue;
          const thisVersionSent = Object.keys(db.sent).some((k) => k.startsWith(`${e.id}:${e.version}:${f.id}:`));
          if (prior && !thisVersionSent && e.version > 1) {
            await deliver(f, e, idempotencyKey(e.id, e.version, f.id, 'updated'), 'updated');
            // gli anticipi già trascorsi per la nuova versione non vanno ripetuti
            for (const adv of f.advances) if (scheduledInstant(e.startsAt, adv).getTime() <= t) db.sent[idempotencyKey(e.id, e.version, f.id, adv)] = { at: now(), ok: true, error: 'coperto da aggiornamento' };
            continue;
          }
          const due = f.advances.filter((adv) => scheduledInstant(e.startsAt, adv).getTime() <= t && !db.sent[idempotencyKey(e.id, e.version, f.id, adv)]);
          if (!due.length) continue;
          const latest = Math.min(...due);
          const publishedLate = e.publishedAt && new Date(e.publishedAt).getTime() > scheduledInstant(e.startsAt, Math.max(...due)).getTime();
          const kind = due.length > 1 || publishedLate || t >= start ? 'late' : 'reminder';
          await deliver(f, e, idempotencyKey(e.id, e.version, f.id, latest), kind);
          for (const adv of due) if (adv !== latest) db.sent[idempotencyKey(e.id, e.version, f.id, adv)] = { at: now(), ok: true, error: 'accorpato' };
        }
      }
      // pulizia invii vecchi di eventi non più presenti o chiusi da oltre 30 giorni
      const live = new Set(db.events.filter((e) => new Date(e.endsAt).getTime() > t - 30 * 86400_000).map((e) => e.id));
      for (const k of Object.keys(db.sent)) if (!live.has(k.split(':')[0])) { delete db.sent[k]; dirty = true; }
      if (dirty) save();
    } finally {
      ticking = false;
    }
  }

  // ---------------------------------------------------------------- http

  async function body<T>(req: http.IncomingMessage, max = 32_768): Promise<T> {
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > max) throw new HttpError(413, 'Contenuto troppo grande');
    }
    try { return (raw ? JSON.parse(raw) : {}) as T; } catch { throw new HttpError(400, 'JSON non valido'); }
  }

  const followHits = new Map<string, number[]>();
  function rateLimit(req: http.IncomingMessage, limit = 30) {
    const ip = clientIp(req);
    const t = Date.now();
    const hits = (followHits.get(ip) ?? []).filter((x) => x > t - 60_000);
    hits.push(t);
    followHits.set(ip, hits);
    if (hits.length > limit) throw new HttpError(429, 'Troppe richieste');
  }

  function publicEvents(url: URL) {
    const t = Date.now();
    const from = url.searchParams.get('from') ? new Date(url.searchParams.get('from')!).getTime() : t - 86400_000;
    const to = url.searchParams.get('to') ? new Date(url.searchParams.get('to')!).getTime() : t + 120 * 86400_000;
    const areas = url.searchParams.get('areas')?.split(',').filter(Boolean);
    const idx = index();
    return db.events
      .filter((e) => e.status === 'published' || (e.status === 'cancelled' && e.publishedAt && new Date(e.startsAt).getTime() > t - 7 * 86400_000))
      .filter((e) => new Date(e.endsAt).getTime() >= from && new Date(e.startsAt).getTime() <= to)
      .filter((e) => !areas?.length || eventTouches(e, areas, idx))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .map(toPublic);
  }

  function follower(b: { id?: string; key?: string }): Follower {
    const f = b.id ? db.followers[b.id] : undefined;
    if (!f || !b.key || f.keyHash !== sha(b.key)) throw new HttpError(403, 'Iscrizione non trovata');
    return f;
  }

  function sanitizeFollow(b: Record<string, unknown>) {
    const known = index();
    const areas = Array.isArray(b.areas) ? [...new Set((b.areas as unknown[]).map(String).filter((a) => known.has(a)))].slice(0, 20) : [];
    const categories = Array.isArray(b.categories) ? (b.categories as Category[]).filter((c) => CATEGORIES.includes(c)) : DEFAULT_CATEGORIES;
    const advances = Array.isArray(b.advances) ? (b.advances as number[]).filter((a) => (ADVANCES as readonly number[]).includes(a)) : DEFAULT_ADVANCES;
    const s = b.subscription as PushSub | undefined;
    const subscription = s && typeof s.endpoint === 'string' && /^https:\/\//.test(s.endpoint) && s.keys?.p256dh && s.keys?.auth
      ? { endpoint: s.endpoint, keys: { p256dh: String(s.keys.p256dh), auth: String(s.keys.auth) } }
      : undefined;
    return { areas, categories, advances: advances.length ? advances : DEFAULT_ADVANCES, enabled: b.enabled !== false, subscription };
  }

  async function handle(req: http.IncomingMessage, res: http.ServerResponse, url: URL): Promise<boolean> {
    const p = url.pathname;
    if (!p.startsWith('/api/ecoalert') && !p.startsWith('/api/admin/ecoalert')) return false;
    const send = (status: number, data: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(data));
    };
    try {
      // ------------------------------------------------ pubblico
      if (p === '/api/ecoalert/areas' && req.method === 'GET') return send(200, { areas: allAreas() }), true;
      if (p === '/api/ecoalert/events' && req.method === 'GET') return send(200, { events: publicEvents(url), updatedAt: now() }), true;
      const one = /^\/api\/ecoalert\/events\/([\w-]+)$/.exec(p);
      if (one && req.method === 'GET') {
        const e = getEvent(one[1]);
        if (!['published', 'cancelled', 'expired'].includes(e.status) || !e.publishedAt) throw new HttpError(404, 'Avviso non trovato');
        return send(200, { event: toPublic(e) }), true;
      }
      if (p === '/api/ecoalert/follow' && req.method === 'POST') {
        rateLimit(req);
        const b = await body<Record<string, unknown>>(req);
        const data = sanitizeFollow(b);
        let f: Follower;
        let key: string | undefined;
        if (b.id) {
          f = follower(b as { id: string; key: string });
          Object.assign(f, data, {
            // spento = nessun indirizzo push conservato (minimizzazione, 04)
            subscription: data.enabled ? data.subscription ?? f.subscription : undefined,
            updatedAt: now(),
            disabledAt: data.subscription ? undefined : f.disabledAt
          });
        } else {
          key = crypto.randomBytes(18).toString('base64url');
          f = { id: uid(), keyHash: sha(key), ...data, createdAt: now(), updatedAt: now() };
          // una sola iscrizione per dispositivo: chi reinstalla l'app non riceve doppioni
          if (data.subscription) for (const [id, other] of Object.entries(db.followers)) if (other.subscription?.endpoint === data.subscription.endpoint) delete db.followers[id];
          db.followers[f.id] = f;
        }
        dirty = true;
        save();
        return send(200, { id: f.id, key, areas: f.areas, push: Boolean(f.subscription) }), true;
      }
      if (p === '/api/ecoalert/follow' && req.method === 'DELETE') {
        rateLimit(req);
        const b = await body<{ id?: string; key?: string }>(req);
        const f = follower(b);
        delete db.followers[f.id];
        for (const k of Object.keys(db.sent)) if (k.includes(`:${f.id}:`)) delete db.sent[k];
        save();
        return send(200, { ok: true }), true;
      }

      // ------------------------------------------------ amministrazione
      if (!p.startsWith('/api/admin/ecoalert')) throw new HttpError(404, 'not found');
      const op = authenticate(req);
      const a = p.slice('/api/admin/ecoalert'.length) || '/';

      if (a === '/me' && req.method === 'GET') return send(200, { name: op.name, role: op.role }), true;

      if (a === '/overview' && req.method === 'GET') {
        need(op, 'read');
        const followers = Object.values(db.followers);
        return send(200, {
          events: [...db.events].sort((x, y) => y.updatedAt.localeCompare(x.updatedAt)),
          sources: db.sources,
          areas: allAreas(),
          stats: {
            followers: followers.length,
            withPush: followers.filter((f) => f.subscription && !f.disabledAt).length,
            sentOk: Object.values(db.sent).filter((s) => s.ok && !s.error).length,
            sentFailed: Object.values(db.sent).filter((s) => !s.ok).length
          }
        }), true;
      }

      if (a === '/audit' && req.method === 'GET') {
        need(op, 'read');
        const entity = url.searchParams.get('entityId');
        return send(200, { audit: db.audit.filter((x) => !entity || x.entityId === entity).slice(-300).reverse() }), true;
      }

      // anteprima: quanti iscritti riceverebbero l'avviso (05: test di abbinamento)
      const match = /^\/events\/([\w-]+)\/matches$/.exec(a);
      if (match && req.method === 'GET') {
        need(op, 'read');
        const e = getEvent(match[1]);
        const idx = index();
        const n = Object.values(db.followers).filter((f) => shouldNotify(f, { ...e, status: 'published' }, idx)).length;
        return send(200, { followers: n }), true;
      }

      if (a === '/events' && req.method === 'POST') {
        need(op, 'edit');
        const input = parseInput(await body(req));
        validateUrl(input.sourceUrl);
        const e = newEvent(op, input);
        save();
        return send(201, { event: e }), true;
      }

      const ev = /^\/events\/([\w-]+)$/.exec(a);
      if (ev && req.method === 'PUT') {
        need(op, 'edit');
        const e = getEvent(ev[1]);
        const live = ['verified', 'published'].includes(e.status);
        if (live) need(op, 'review'); // un avviso già verificato lo modifica solo un revisore
        if (['cancelled', 'expired'].includes(e.status)) throw new HttpError(409, 'Avviso chiuso: non modificabile');
        const before = structuredClone(e);
        const input = parseInput(await body(req), e);
        validateUrl(input.sourceUrl);
        if (new Date(input.endsAt) <= new Date(input.startsAt)) throw new HttpError(400, 'La fine deve essere dopo l’inizio');
        if (live) {
          const blockers = reviewBlockers(input, index());
          if (blockers.length) throw new HttpError(422, blockers.join(' · '));
        }
        const relevant = (['startsAt', 'endsAt', 'areas', 'parkingBan', 'category'] as const).some((k) => JSON.stringify(before[k]) !== JSON.stringify(input[k]));
        Object.assign(e, input, { updatedBy: op.name, updatedAt: now() });
        if (live && relevant) {
          e.version++;
          e.verifiedBy = op.name;
          e.verifiedAt = now();
        }
        audit(op.name, live ? `update (v${e.version})` : 'update', 'event', e.id, before, e);
        save();
        return send(200, { event: e }), true;
      }

      const act = /^\/events\/([\w-]+)\/(submit|verify|publish|reject|cancel|reopen)$/.exec(a);
      if (act && req.method === 'POST') {
        const e = getEvent(act[1]);
        transition(op, e, act[2], await body(req));
        save();
        return send(200, { event: e }), true;
      }

      if (a === '/sources' && req.method === 'POST') {
        need(op, 'edit');
        const b = await body<Record<string, unknown>>(req);
        const name = clean(b.name, 200);
        if (!name) throw new HttpError(400, 'Serve il nome della fonte');
        const urlS = clean(b.url, 1000);
        validateUrl(urlS);
        const type = (['municipality', 'operator', 'official_notice', 'open_data', 'manual', 'other'] as SourceType[]).includes(b.type as SourceType) ? (b.type as SourceType) : 'other';
        const s: Source = { id: uid(), name, type, url: urlS, contactEmail: clean(b.contactEmail, 200), reuseTerms: clean(b.reuseTerms, 500), notes: clean(b.notes, 1000), checkedAt: now(), active: true, createdAt: now() };
        db.sources.push(s);
        audit(op.name, 'create', 'source', s.id, undefined, s);
        save();
        return send(201, { source: s }), true;
      }

      const imp = /^\/imports\/(eventi|aree|fonti)$/.exec(a);
      if (imp && req.method === 'POST') {
        const b = await body<{ csv?: string }>(req, 600_000);
        if (typeof b.csv !== 'string' || !b.csv.trim()) throw new HttpError(400, 'File CSV vuoto');
        const report = importCsv(op, imp[1], b.csv);
        save();
        return send(200, { report }), true;
      }

      throw new HttpError(404, 'not found');
    } catch (err) {
      if (dirty) save();
      const status = err instanceof HttpError ? err.status : 400;
      send(status, { error: (err as Error).message });
      return true;
    }
  }

  setInterval(() => void tick(), 30_000);
  void tick();

  return {
    handle,
    tick,
    stats: () => ({ events: db.events.length, followers: Object.keys(db.followers).length }),
    /** solo per i test */
    _db: db
  };
}

export type { EventStatus };
