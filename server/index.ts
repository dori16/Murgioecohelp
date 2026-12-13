/**
 * Server minimo per le Web Push serali.
 *
 *  - dev:  `npm run push:server` (porta 4351, Vite su 4350 fa da proxy per /api)
 *  - prod: `npm run build && npm start` → serve anche dist/ sulla porta PORT (default 4350)
 *
 * Le chiavi VAPID vengono create al primo avvio in server/data/vapid.json.
 * Le iscrizioni stanno in server/data/subs.json.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as webpush from 'web-push';
import { reminderText } from '../src/lib/schedule.ts';
import { ZONE_BY_ID } from '../src/data/index.ts';
import { createEcoAlert } from './ecoalert.ts';
import { createCitta } from './citta.ts';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA = process.env.MURGIO_DATA_DIR ? path.resolve(process.env.MURGIO_DATA_DIR) : path.join(ROOT, 'data');
const DIST = path.join(ROOT, '..', 'dist');
const SERVE_DIST = process.env.SERVE_DIST === '1';
const PORT = Number(process.env.PORT ?? (SERVE_DIST ? 4350 : 4351));
const CONTACT = process.env.VAPID_SUBJECT ?? 'mailto:admin@example.invalid';

fs.mkdirSync(DATA, { recursive: true });

// ---------------------------------------------------------------- chiavi & storage

interface Vapid { publicKey: string; privateKey: string }
const vapidFile = path.join(DATA, 'vapid.json');
const vapid: Vapid = fs.existsSync(vapidFile)
  ? JSON.parse(fs.readFileSync(vapidFile, 'utf8'))
  : (() => {
      const k = webpush.generateVAPIDKeys();
      fs.writeFileSync(vapidFile, JSON.stringify(k, null, 2), { mode: 0o600 });
      console.log('Create nuove chiavi VAPID in', vapidFile);
      return k;
    })();
webpush.setVapidDetails(CONTACT, vapid.publicKey, vapid.privateKey);

interface Sub {
  subscription: webpush.PushSubscription;
  zoneId: string;
  time: string;
  tz: string;
  lastSent?: string;
}
const subsFile = path.join(DATA, 'subs.json');
let subs: Record<string, Sub> = fs.existsSync(subsFile) ? JSON.parse(fs.readFileSync(subsFile, 'utf8')) : {};
const save = () => fs.writeFileSync(subsFile, JSON.stringify(subs, null, 2));

// ---------------------------------------------------------------- Città: statistiche, ambiente, guida

const citta = createCitta({ dataDir: DATA });

// ---------------------------------------------------------------- EcoAlert (divieti di sosta)

const ecoalert = createEcoAlert({
  dataDir: DATA,
  dryRun: process.env.ECOALERT_DRY_RUN === '1',
  send: async (sub, payload, ttl) => {
    await webpush.sendNotification(sub, payload, { TTL: ttl, urgency: 'high' });
  }
});

// ---------------------------------------------------------------- scheduler

function nowIn(tz: string): Date {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23'
    }).formatToParts(new Date()).map((p) => [p.type, p.value])
  );
  return new Date(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
}

async function tick() {
  let changed = false;
  for (const [endpoint, s] of Object.entries(subs)) {
    const local = nowIn(s.tz || 'Europe/Rome');
    const today = local.toDateString();
    const [h, m] = s.time.split(':').map(Number);
    const minutes = local.getHours() * 60 + local.getMinutes();
    if (s.lastSent === today || minutes < h * 60 + m || local.getHours() >= 23) continue;
    s.lastSent = today;
    changed = true;
    const r = reminderText(s.zoneId, local);
    if (!r) continue;
    try {
      await webpush.sendNotification(s.subscription, JSON.stringify({ kind: 'evening', ...r }), { TTL: 3 * 3600, urgency: 'high' });
      console.log(`[push] ${s.zoneId} → ${r.title}`);
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) delete subs[endpoint];
      console.warn('[push] errore', code ?? err);
    }
  }
  if (changed) save();
}
setInterval(() => void tick(), 30_000);

// ---------------------------------------------------------------- http

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2'
};

function json(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function readBody<T>(req: http.IncomingMessage): Promise<T> {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 16_384) throw new Error('payload troppo grande');
  }
  return JSON.parse(raw) as T;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  try {
    if (url.pathname === '/api/push/key' && req.method === 'GET') return json(res, 200, { publicKey: vapid.publicKey });

    if (url.pathname === '/api/push/subscribe' && req.method === 'POST') {
      const b = await readBody<Partial<Sub>>(req);
      const endpoint = b.subscription?.endpoint;
      if (!endpoint || !/^https:\/\//.test(endpoint) || !b.zoneId || !ZONE_BY_ID[b.zoneId] || !/^\d\d:\d\d$/.test(b.time ?? ''))
        return json(res, 400, { error: 'dati non validi' });
      const prev = subs[endpoint];
      subs[endpoint] = {
        subscription: b.subscription!,
        zoneId: b.zoneId,
        time: b.time!,
        tz: typeof b.tz === 'string' ? b.tz : 'Europe/Rome',
        // se cambia l'orario, lascia ripartire l'invio di oggi
        lastSent: prev && prev.time === b.time ? prev.lastSent : undefined
      };
      save();
      return json(res, 200, { ok: true });
    }

    if (url.pathname === '/api/push/unsubscribe' && req.method === 'POST') {
      const b = await readBody<{ endpoint?: string }>(req);
      if (b.endpoint) delete subs[b.endpoint];
      save();
      return json(res, 200, { ok: true });
    }

    if (await ecoalert.handle(req, res, url)) return;
    if (await citta.handle(req, res, url)) return;

    if (url.pathname.startsWith('/api/')) return json(res, 404, { error: 'not found' });

    if (SERVE_DIST) {
      const rel = path.normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
      let file = path.join(DIST, rel);
      if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
      const ext = path.extname(file);
      const immutable = rel.startsWith('assets/');
      res.writeHead(200, {
        'content-type': MIME[ext] ?? 'application/octet-stream',
        'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'strict-origin-when-cross-origin'
      });
      return fs.createReadStream(file).pipe(res);
    }
    json(res, 404, { error: 'not found' });
  } catch (err) {
    json(res, 400, { error: String((err as Error).message) });
  }
});

server.listen(PORT, () => {
  const ea = ecoalert.stats();
  console.log(`Murgio push server su http://localhost:${PORT} · ${Object.keys(subs).length} iscritti · EcoAlert: ${ea.events} avvisi, ${ea.followers} iscritti · guida foto: ${citta.photoEnabled ? "attiva" : "non attiva (manca ANTHROPIC_API_KEY)"}`);
});
