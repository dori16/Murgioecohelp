/**
 * Gestione operatori EcoAlert (i token non vengono mai salvati in chiaro).
 *
 *   npm run ecoalert:user -- list
 *   npm run ecoalert:user -- add <nome> <admin|editor|reviewer|viewer>   → stampa il token UNA volta
 *   npm run ecoalert:user -- reset <nome>                                → nuovo token
 *   npm run ecoalert:user -- remove <nome>
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const DATA = process.env.MURGIO_DATA_DIR ? path.resolve(process.env.MURGIO_DATA_DIR) : path.join(path.dirname(fileURLToPath(import.meta.url)), 'data');
const FILE = path.join(DATA, 'ecoalert-users.json');
const ROLES = ['admin', 'editor', 'reviewer', 'viewer'];
type Op = { name: string; role: string; tokenHash: string; createdAt: string };

const read = (): Op[] => (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : []);
const write = (ops: Op[]) => {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(ops, null, 2), { mode: 0o600 });
};
const token = () => crypto.randomBytes(24).toString('base64url');
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

const [cmd, name, role] = process.argv.slice(2);
const ops = read();

if (cmd === 'list' || !cmd) {
  if (!ops.length) console.log('Nessun operatore. Il primo "admin" viene creato all’avvio del server.');
  for (const o of ops) console.log(`${o.name.padEnd(20)} ${o.role.padEnd(9)} dal ${o.createdAt.slice(0, 10)}`);
} else if (cmd === 'add') {
  if (!name || !ROLES.includes(role)) throw new Error(`Uso: add <nome> <${ROLES.join('|')}>`);
  if (ops.some((o) => o.name === name)) throw new Error(`L’operatore ${name} esiste già (usa reset)`);
  const t = token();
  write([...ops, { name, role, tokenHash: sha(t), createdAt: new Date().toISOString() }]);
  console.log(`Creato ${name} (${role}). Token di accesso — consegnalo in modo sicuro, non verrà più mostrato:\n${t}`);
} else if (cmd === 'reset') {
  const o = ops.find((x) => x.name === name);
  if (!o) throw new Error(`Operatore ${name} non trovato`);
  const t = token();
  o.tokenHash = sha(t);
  write(ops);
  console.log(`Nuovo token per ${name}:\n${t}`);
} else if (cmd === 'remove') {
  if (!ops.some((o) => o.name === name)) throw new Error(`Operatore ${name} non trovato`);
  if (ops.filter((o) => o.role === 'admin' && o.name !== name).length === 0 && ops.find((o) => o.name === name)?.role === 'admin')
    throw new Error('Non puoi rimuovere l’ultimo amministratore');
  write(ops.filter((o) => o.name !== name));
  console.log(`Rimosso ${name}`);
} else {
  console.log('Comandi: list | add <nome> <ruolo> | reset <nome> | remove <nome>');
}
