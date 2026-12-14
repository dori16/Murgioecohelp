/**
 * Indirizzo del visitatore, per i limiti "per persona" (tentativi di accesso, foto all'ora…).
 *
 * Percorsi possibili:
 *  - Netlify → Tailscale Funnel → server: Netlify aggiunge `x-murgio-proxy` (segreto PROXY_SECRET, mai su GitHub)
 *    e l'IP vero in `x-nf-client-connection-ip`. Ci fidiamo di quell'intestazione solo se il segreto torna.
 *  - Tailscale Funnel → server: la connessione arriva da 127.0.0.1 e Funnel *sostituisce* X-Forwarded-For
 *    con l'IP vero (verificato: un valore messo dal client non passa), quindi lì è affidabile.
 *  - rete locale: vale l'indirizzo della connessione.
 */
import type http from 'node:http';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || '';

export function clientIp(req: http.IncomingMessage): string {
  const secret = process.env.PROXY_SECRET;
  if (secret && one(req.headers['x-murgio-proxy']) === secret) {
    const nf = one(req.headers['x-nf-client-connection-ip']);
    if (nf) return nf;
  }
  const sock = req.socket.remoteAddress ?? '?';
  if (LOOPBACK.has(sock)) {
    const xff = one(req.headers['x-forwarded-for']).split(',').pop()?.trim();
    if (xff) return xff;
  }
  return sock;
}
