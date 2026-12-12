/**
 * Test di accettazione EcoAlert (pacchetto tecnico, 05): `npm run test:ecoalert`.
 * Usa una cartella dati temporanea e un invio push finto: non tocca server/data.
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createEcoAlert } from './ecoalert.ts';
import { BASE_AREAS, romeLocalToIso, isoToRomeLocal } from '../src/lib/ecoalert.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ea-'));
const sent: { endpoint: string; payload: any }[] = [];
const ea = createEcoAlert({ dataDir: dir, send: async (sub, payload) => { sent.push({ endpoint: sub.endpoint, payload: JSON.parse(payload) }); } });
const token = fs.readFileSync(path.join(dir, 'ECOALERT_PRIMO_ACCESSO.txt'), 'utf8').split('\n')[1];
const srv = http.createServer(async (req, res) => { const u = new URL(req.url!, 'http://x'); if (!(await ea.handle(req, res, u))) { res.writeHead(404); res.end(); } });
await new Promise<void>((r) => srv.listen(0, r));
const base = `http://127.0.0.1:${(srv.address() as any).port}`;
let fails = 0;
const ok = (c: boolean, m: string) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
async function call(method: string, p: string, body?: unknown, tok = token) {
  const r = await fetch(base + p, { method, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json() as any };
}

console.log('Fuso orario');
ok(romeLocalToIso('2026-12-20T06:00') === '2026-12-20T06:00:00+01:00', 'inverno +01:00');
ok(romeLocalToIso('2026-07-20T06:00') === '2026-07-20T06:00:00+02:00', 'estate +02:00');
ok(isoToRomeLocal('2026-07-20T04:00:00Z') === '2026-07-20T06:00', 'ISO→locale');

const via = BASE_AREAS.find((a) => a.type === 'street' && a.parentId === 'q:u_centro')!;
const other = BASE_AREAS.find((a) => a.type === 'street' && a.parentId === 'q:u_paolotti')!;
const contrada = BASE_AREAS.find((a) => a.type === 'contrada')!;
const sub = (n: string) => ({ endpoint: `https://push.example/${n}`, keys: { p256dh: 'x', auth: 'y' } });

console.log('Iscrizioni');
const fA = (await call('POST', '/api/ecoalert/follow', { areas: [via.id], subscription: sub('A'), advances: [1440, 120] }, '')).data;
const fB = (await call('POST', '/api/ecoalert/follow', { areas: [other.id], subscription: sub('B') }, '')).data;
const fC = (await call('POST', '/api/ecoalert/follow', { areas: [contrada.id], subscription: sub('C') }, '')).data;
ok(fA.id && fA.key && fA.push, 'iscrizione A creata con chiave');
const bad = await call('POST', '/api/ecoalert/follow', { id: fA.id, key: 'sbagliata', areas: [] }, '');
ok(bad.status === 403, 'modifica con chiave errata rifiutata');

console.log('Ruoli e sicurezza');
ok((await call('GET', '/api/admin/ecoalert/me', undefined, 'falso')).status === 401, 'token errato → 401');
const users = JSON.parse(fs.readFileSync(path.join(dir, 'ecoalert-users.json'), 'utf8'));
const crypto = await import('node:crypto');
const edTok = 'editor-token-di-prova-123456';
users.push({ name: 'red', role: 'editor', tokenHash: crypto.createHash('sha256').update(edTok).digest('hex'), createdAt: '' });
fs.writeFileSync(path.join(dir, 'ecoalert-users.json'), JSON.stringify(users));
const src = (await call('GET', '/api/admin/ecoalert/overview')).data.sources[0];

const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
const draft = await call('POST', '/api/admin/ecoalert/events', {
  title: 'Lavaggio strade', category: 'street_washing', startsAt: inHours(1), endsAt: inHours(4),
  parkingBan: 'confirmed', removalEnforced: true, sourceId: src.id, sourceReference: 'Ord. n. 123/2026',
  areas: [{ areaId: via.id, segment: 'dal civico 1 al 40' }]
}, edTok);
ok(draft.status === 201 && draft.data.event.status === 'draft', 'redattore crea una bozza');
const id = draft.data.event.id;
ok((await call('POST', `/api/admin/ecoalert/events/${id}/submit`, {}, edTok)).data.event.status === 'needs_review', 'redattore manda in verifica');
ok((await call('POST', `/api/admin/ecoalert/events/${id}/verify`, { checklist: { a: true, b: true, c: true, d: true, e: true, f: true } }, edTok)).status === 403, 'redattore NON può verificare');
ok((await call('POST', `/api/admin/ecoalert/events/${id}/verify`, { checklist: { a: true } })).status === 422, 'verifica senza checklist completa rifiutata');
ok((await call('POST', `/api/admin/ecoalert/events/${id}/publish`)).status === 409, 'non si pubblica senza verifica');
ok((await call('GET', '/api/ecoalert/events', undefined, '')).data.events.length === 0, 'bozza non visibile al pubblico');
const checklist = Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((k) => [k, true]));
ok((await call('POST', `/api/admin/ecoalert/events/${id}/verify`, { checklist })).data.event.status === 'verified', 'revisore verifica');
ok((await call('GET', `/api/admin/ecoalert/events/${id}/matches`)).data.followers === 1, 'anteprima: 1 iscritto interessato');
ok((await call('POST', `/api/admin/ecoalert/events/${id}/publish`)).data.event.status === 'published', 'pubblicato');

// evento senza divieto confermato e evento in contrada
const info = await call('POST', '/api/admin/ecoalert/events', { title: 'Spazzamento', category: 'street_washing', startsAt: inHours(1), endsAt: inHours(2), parkingBan: 'not_confirmed', removalEnforced: null, sourceId: src.id, areas: [{ areaId: via.id }] });
for (const a of ['submit', 'verify', 'publish']) await call('POST', `/api/admin/ecoalert/events/${info.data.event.id}/${a}`, { checklist });
const sagra = await call('POST', '/api/admin/ecoalert/events', { title: 'Sagra', category: 'festival', startsAt: inHours(30), endsAt: inHours(34), parkingBan: 'confirmed', removalEnforced: null, sourceId: src.id, sourceUrl: 'https://example.org/ord.pdf', areas: [{ areaId: contrada.parentId }] });
for (const a of ['submit', 'verify', 'publish']) await call('POST', `/api/admin/ecoalert/events/${sagra.data.event.id}/${a}`, { checklist });

console.log('Notifiche');
await ea.tick();
const toA = sent.filter((s) => s.endpoint.endsWith('/A'));
ok(toA.length === 1, `A riceve 1 avviso (pubblicato tardi, accorpato) — ricevuti ${toA.length}`);
ok(toA[0]?.payload.title.includes('Nuovo divieto') && /dicembre|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre/.test(toA[0]?.payload.body) && !/domani/i.test(toA[0]?.payload.body), 'testo con data esplicita, senza "domani"');
ok(!sent.some((s) => s.endpoint.endsWith('/B')), 'B (altra via) non riceve nulla');
ok(!sent.some((s) => s.payload.body.includes('Spazzamento') || s.payload.eventId === info.data.event.id), 'divieto non confermato: nessuna notifica');
ok(!sent.some((s) => s.endpoint.endsWith('/C')), 'C: sagra a 30h, con anticipi 24h/2h ancora nessun invio');
const n1 = sent.length;
await ea.tick();
ok(sent.length === n1, 'secondo giro: nessun doppione');

console.log('Aggiornamento e annullamento');
const upd = await call('PUT', `/api/admin/ecoalert/events/${id}`, { endsAt: inHours(5) });
ok(upd.data.event.version === 2, 'modifica di orario → versione 2');
ok((await call('PUT', `/api/admin/ecoalert/events/${id}`, { endsAt: inHours(6) }, edTok)).status === 403, 'redattore non modifica un avviso pubblicato');
await ea.tick();
ok(sent.filter((s) => s.endpoint.endsWith('/A')).at(-1)?.payload.title.includes('aggiornato'), 'A riceve "Avviso aggiornato"');
await call('POST', `/api/admin/ecoalert/events/${id}/cancel`, { reason: 'Ordinanza revocata' });
await ea.tick();
ok(sent.filter((s) => s.endpoint.endsWith('/A')).at(-1)?.payload.title.includes('annullato'), 'A riceve "Avviso annullato"');
const n2 = sent.length;
await ea.tick();
ok(sent.length === n2, 'annullato: nessun altro invio');
const pub = (await call('GET', '/api/ecoalert/events', undefined, '')).data.events;
ok(pub.some((e: any) => e.status === 'cancelled') && !JSON.stringify(pub).includes('createdBy'), 'pubblico vede l’annullamento, senza dati operatori');

console.log('Import CSV');
const csv = `title,category,area_official_code,street_segment_description,starts_at,ends_at,timezone,parking_ban_status,parking_ban_details,removal_enforced,source_name,source_url,source_reference,source_published_at,notes
Mercato straordinario,market,"${via.name}",intero tratto,2027-01-10 07:00,2027-01-10 14:00,Europe/Rome,confirmed,,true,Albo Pretorio,https://example.org/a.pdf,Ord. 5/2027,,
Senza fonte,market,"${via.name}",,2027-01-11T07:00:00+01:00,2027-01-11T14:00:00+01:00,Europe/Rome,confirmed,,,,,,,
Via inesistente,market,Via Che Non Esiste,,2027-01-12 07:00,2027-01-12 14:00,Europe/Rome,confirmed,,,Albo,https://example.org/b.pdf,,,`;
const rep = (await call('POST', '/api/admin/ecoalert/imports/eventi', { csv })).data.report;
ok(rep[0].ok && rep[0].message.includes('da verificare'), 'riga completa → da verificare (mai pubblicata)');
ok(!rep[1].ok && !rep[2].ok, 'righe senza fonte o con via sconosciuta scartate');
const ov = (await call('GET', '/api/admin/ecoalert/overview')).data;
const imported = ov.events.find((e: any) => e.title === 'Mercato straordinario');
ok(imported.startsAt === '2027-01-10T06:00:00.000Z', 'ora locale del CSV interpretata come Europe/Rome');
ok((await call('GET', '/api/admin/ecoalert/audit')).data.audit.length > 8, 'registro delle operazioni popolato');
const areaCsv = `official_code,name,area_type,parent_name,aliases,municipality,province,source_url,notes\nMF-123,Via Nuova di Prova,street,Quartiere Mercato,Nuova Prova|V. Nuova,Martina Franca,TA,,`;
ok((await call('POST', '/api/admin/ecoalert/imports/aree', { csv: areaCsv }, edTok)).status === 403, 'solo l’amministratore importa aree');
ok((await call('POST', '/api/admin/ecoalert/imports/aree', { csv: areaCsv })).data.report[0].ok, 'aree importate con alias');

console.log('Cancellazione dati');
ok((await call('DELETE', '/api/ecoalert/follow', { id: fA.id, key: fA.key }, '')).data.ok, 'iscritto cancella i propri dati');
ok(!ea._db.followers[fA.id], 'iscrizione rimossa');

srv.close();
fs.rmSync(dir, { recursive: true });
console.log(fails ? `\n${fails} test FALLITI` : '\nTutti i test superati');
process.exit(fails ? 1 : 0);
