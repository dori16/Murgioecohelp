/**
 * "Parla con Murgio": risposte offline, senza AI, costruite dai dati dell'app.
 * Riconosce l'argomento con parole chiave (IT/EN/DE) e risponde con calendario, rifiutologo, mercato,
 * avvisi di sosta, eventi, locali, monumenti, numeri della raccolta e contatti.
 */
import type { Tab } from '../App.tsx';
import { CONTACTS, ZONE_BY_ID, DEFAULT_ZONE_ID, COLLECTED_FRACTIONS, type Fraction } from '../data/index.ts';
import { MONUMENTS, type Monument } from '../data/monuments.ts';
import { getPrefs } from './prefs.ts';
import { addDays, formatDay, fractionName, fractionsOn, joinFractions, startOfDay, tonight, upcomingPickups } from './schedule.ts';
import { searchWaste } from './waste.ts';
import { normalize } from './streets.ts';
import { area, VERIFIED, nextMarket } from './mercato.ts';
import { distanceKm, latest, type CityEvent, type Place, type StatsData } from './citta.ts';
import { formatSpan, type PublicEvent } from './ecoalert.ts';
import { loc, locale, lower, nounCase, t } from './i18n.ts';

export interface Act { label: string; tab: Tab; query?: string }
export interface Reply { text: string; acts?: Act[] }
export interface ChatData { events: CityEvent[]; places: Place[]; stats: StatsData; bans: PublicEvent[]; now?: Date }

const CENTRO = { lat: 40.7055, lon: 17.3366 };

// ------------------------------------------------------------------ parole chiave (già normalizzate: minuscole, senza accenti)
// se l'ultima parola è corta deve essere intera ("dove va" non è "dove vado"); se è lunga vale come radice ("ristorant")
const RX = new Map<string, RegExp>();
const rx = (w: string) => RX.get(w) ?? RX.set(w, new RegExp((w.split(' ').at(-1)!.length <= 4 ? `\\b${w}\\b` : `\\b${w}`))).get(w)!;
const has = (q: string, words: string[]) => words.some((w) => rx(w).test(q));
const KW = {
  greet: ['ciao', 'salve', 'buongiorno', 'buonasera', 'hello', 'hi', 'hey', 'hallo', 'servus', 'guten tag', 'guten morgen', 'moin'],
  thanks: ['grazie', 'thanks', 'thank you', 'danke'],
  help: ['aiuto', 'cosa sai', 'cosa puoi', 'che sai fare', 'help', 'what can you', 'hilfe', 'was kannst'],
  wasteQ: ['dove butto', 'dove si butta', 'dove va', 'dove vanno', 'dove metto', 'dove lo butto', 'dove la butto', 'in quale', 'che bidone', 'quale bidone', 'come si butta', 'where do', 'where does', 'where should', 'where can i throw', 'which bin', 'how do i throw', 'wohin', 'welche tonne', 'wo entsorge'],
  when: ['quando', 'che giorno', 'quale giorno', 'passa', 'ritiro', 'ritirano', 'when', 'what day', 'wann', 'welcher tag', 'abholung'],
  pickup: ['stasera', 'stanotte', 'domani', 'mastell', 'esporre', 'espongo', 'raccolta', 'calendario', 'bidoni', 'cosa butto stasera', 'tonight', 'tomorrow', 'collection', 'pickup', 'pick up', 'bins out', 'heute abend', 'morgen', 'mullabfuhr', 'tonne raus', 'tonnen'],
  market: ['mercato', 'mercati', 'bancarell', 'market', 'markt', 'wochenmarkt'],
  parking: ['parcheggi', 'parcheggio', 'parcheggiare', 'sosta', 'divieto', 'rimozione', 'carro attrezzi', 'multa', 'parking', 'park', 'tow', 'parken', 'halteverbot', 'parkverbot', 'abschlepp'],
  events: ['evento', 'eventi', 'concert', 'spettacol', 'teatro', 'mostra', 'cosa fare', 'cosa c e', 'che si fa', 'festa', 'sagra', 'event', 'show', 'whats on', 'what s on', 'what to do', 'veranstaltung', 'konzert', 'ausstellung', 'was ist los', 'theater'],
  eat: ['mangiare', 'mangio', 'ristorant', 'pizzeri', 'pizza', 'cena', 'pranzo', 'trattori', 'osteri', 'braceri', 'fornell', 'eat', 'food', 'restaurant', 'dinner', 'lunch', 'essen', 'abendessen', 'mittagessen'],
  drink: ['bar', 'caffe', 'gelat', 'aperitiv', 'birra', 'pub', 'drink', 'coffee', 'ice cream', 'beer', 'kaffee', 'eis', 'bier', 'kneipe'],
  stats: ['differenziata', 'percentual', 'statistic', 'quanto ricicl', 'dati raccolta', 'recycling rate', 'statistics', 'recyclingquote', 'quote'],
  contacts: ['telefono', 'numero', 'contatt', 'chiamare', 'ingombrant', 'gial', 'polizia', 'vigili', 'segnal', 'abbandon', 'phone', 'call', 'contact', 'bulky', 'police', 'report', 'telefon', 'sperrmull', 'anrufen', 'polizei', 'melden'],
  sights: ['monument', 'cosa vedere', 'da vedere', 'visitare', 'chiese', 'sight', 'what to see', 'visit', 'sehenswurdig', 'besichtigen'],
  today: ['oggi', 'stasera', 'today', 'tonight', 'heute'],
  tomorrow: ['domani', 'tomorrow', 'morgen'],
  weekend: ['weekend', 'fine settimana', 'sabato', 'domenica', 'wochenende', 'saturday', 'sunday', 'samstag', 'sonntag']
};

const FRACTION_WORDS: [Fraction, string[]][] = [
  ['Organico', ['organico', 'umido', 'organic', 'food waste', 'biomull', 'bioabfall']],
  ['Carta e Cartone', ['carta', 'cartone', 'paper', 'cardboard', 'papier', 'karton', 'pappe']],
  ['Plastica e Metalli', ['plastica', 'metalli', 'lattin', 'plastic', 'metal', 'cans', 'plastik', 'kunststoff', 'gelbe']],
  ['Vetro', ['vetro', 'glass', 'glas']],
  ['Non Riciclabile', ['secco', 'indifferenziat', 'non riciclabile', 'residual', 'general waste', 'restmull']]
];

const GENERIC = new Set('chiesa basilica palazzo porta torre piazza della delle dello degli san santa santo sant di del dei the of and church palace gate tower square kirche palast platz tor turm'.split(' '));
const MON_INDEX = MONUMENTS.map((m) => {
  const all = [...new Set([m.name.it, m.name.en, m.name.de ?? ''].flatMap((n) => normalize(n).split(' ')))].filter((w) => w.length > 3);
  return { m, words: all.filter((w) => !GENERIC.has(w)), generic: all.filter((w) => GENERIC.has(w)) };
});
/** Nome specifico ("ducale", "martino") oppure parola generica che indica un solo luogo ("basilica"). */
function findMonument(q: string): Monument | null {
  const scored = MON_INDEX.map((x) => ({ m: x.m, s: x.words.filter((w) => rx(w).test(q)).length * 2 + x.generic.filter((w) => rx(w).test(q)).length }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);
  if (!scored.length) return null;
  if (scored[0].s >= 2 && (scored.length === 1 || scored[0].s > scored[1].s)) return scored[0].m;
  return scored.length === 1 ? scored[0].m : null;
}

// ------------------------------------------------------------------ utilità
const zone = () => ZONE_BY_ID[getPrefs().zoneId] ?? ZONE_BY_ID[DEFAULT_ZONE_ID];
const bullet = (lines: string[]) => lines.map((l) => '• ' + l).join('\n');
const eventWhen = (e: CityEvent) => {
  const s = new Date(e.start);
  const d = s.toLocaleDateString(locale(), { timeZone: 'Europe/Rome', weekday: 'short', day: 'numeric', month: 'short' });
  const h = s.toLocaleTimeString(locale(), { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' });
  return Date.parse(e.end) - s.getTime() > 20 * 3600_000 ? t('fino al {d}', { d: new Date(e.end).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) }) : h === '00:00' ? d : `${d}, ${h}`;
};
const firstSentences = (s: string, max = 260) => {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const dot = cut.lastIndexOf('. ');
  return (dot > 80 ? cut.slice(0, dot + 1) : cut.trimEnd() + '…');
};

function nextFor(f: Fraction, now: Date) {
  return upcomingPickups(zone(), now, 30).find((p) => p.fractions.includes(f));
}

// ------------------------------------------------------------------ risposte
function pickupReply(q: string, now: Date): Reply {
  const z = zone();
  const night = now.getHours() < 6;
  const tomorrowAsked = has(q, KW.tomorrow) && !has(q, ['stasera', 'tonight', 'heute abend']);
  const evening = tomorrowAsked && !night ? addDays(now, 1) : now;
  const tn = night && !tomorrowAsked ? { date: startOfDay(now), fractions: fractionsOn(z, now) } : tonight(z, evening);
  const label = tomorrowAsked && !night ? t('Domani sera') : night ? t('Stanotte') : t('Stasera');
  const head = tn.fractions.length
    ? t('{when}, zona {z}: esponi {f}.', { when: label, z: z.name, f: nounCase(joinFractions(tn.fractions)) })
    : t('{when}, zona {z}: niente mastelli.', { when: label, z: z.name });
  const next = upcomingPickups(z, tn.date, 3).map((p) => `${formatDay(p.date)}: ${joinFractions(p.fractions)}`);
  const rule = z.id === 'u_centro' ? t('Fuori 20:00–06:00 · centro storico 05:00–08:00 del giorno stesso') : t('Fuori dalle 20:00, entro le 06:00 · niente sacco nero');
  return {
    text: `${head}\n${rule}\n\n${t('Prossimi ritiri')}:\n${bullet(next)}${getPrefs().street ? '' : '\n\n' + t('Non so ancora la tua via: la scegli in Oggi, in alto.')}`,
    acts: [{ label: t('Calendario'), tab: 'calendario' }]
  };
}

function fractionReply(f: Fraction, now: Date): Reply {
  const p = nextFor(f, now);
  if (!p) return { text: t('Non trovo un ritiro di {f} nelle prossime settimane per la zona {z}.', { f: fractionName(f), z: zone().name }), acts: [{ label: t('Calendario'), tab: 'calendario' }] };
  const eve = addDays(p.date, -1);
  return {
    text: t('{f} nella zona {z}: ritiro {d}. Esponi il mastello {e} dalle 20:00.', {
      f: fractionName(f), z: zone().name, d: lower(formatDay(p.date)), e: lower(formatDay(eve))
    }),
    acts: [{ label: t('Calendario'), tab: 'calendario' }]
  };
}

// i rifiuti sono in italiano: qualche parola comune in inglese e tedesco
const ITEM_IT: Record<string, string> = {
  batteries: 'pile', battery: 'pile', batterien: 'pile', batterie: 'pile', bottle: 'bottiglia', bottles: 'bottiglia', flasche: 'bottiglia', flaschen: 'bottiglia',
  can: 'lattina', cans: 'lattina', dose: 'lattina', dosen: 'lattina', newspaper: 'giornali', newspapers: 'giornali', zeitung: 'giornali', zeitungen: 'giornali',
  oil: 'olio', ol: 'olio', medicine: 'farmaci', medicines: 'farmaci', medikamente: 'farmaci', clothes: 'indumenti', kleidung: 'indumenti',
  capsule: 'capsule', capsules: 'capsule', kapseln: 'capsule', nappies: 'pannolini', diapers: 'pannolini', windeln: 'pannolini',
  jar: 'barattolo', jars: 'barattolo', glas: 'vetro', paper: 'carta', papier: 'carta', cardboard: 'cartone', karton: 'cartone', bulb: 'lampadine', bulbs: 'lampadine'
};

function wasteReply(q: string, now: Date): Reply | null {
  q = q.split(' ').map((w) => ITEM_IT[w] ?? w).join(' ');
  const item = q.replace(/\b(dove|si|butto|buttare|butta|va|vanno|metto|lo|la|le|gli|il|i|in|quale|che|bidone|come|where|do|does|should|can|go|goes|i|throw|put|which|bin|the|a|wohin|welche|tonne|wo|entsorge|ich|mit|den|die|das)\b/g, ' ').trim();
  const hits = searchWaste(item || q, 3);
  if (!hits.length) return null;
  const h = hits[0];
  const lines = [`${h.emoji ? h.emoji + ' ' : ''}${h.name}: ${fractionName(h.fraction)}.`, h.how];
  if (COLLECTED_FRACTIONS.includes(h.fraction)) {
    const p = nextFor(h.fraction, now);
    if (p) lines.push(t('Prossimo ritiro nella tua zona: {d}.', { d: lower(formatDay(p.date)) }));
  }
  if (hits.length > 1) lines.push(t('Forse cercavi anche: {x}.', { x: hits.slice(1).map((x) => x.name).join(', ') }));
  return { text: lines.filter(Boolean).join('\n'), acts: [{ label: t('Rifiutologo'), tab: 'rifiuti' }] };
}

function marketReply(now: Date): Reply {
  const { date, moved } = nextMarket(now);
  const isToday = startOfDay(date).getTime() === startOfDay(now).getTime();
  const when = isToday ? t('oggi') : lower(formatDay(date));
  return {
    text:
      t('Il mercato settimanale è il mercoledì mattina: il prossimo è {d}.', { d: when }) +
      (moved ? ' ' + t('Questa settimana la data è spostata.') : '') +
      '\n' + t('Nell’area del mercato non si può parcheggiare:') + ' ' + area().join(', ') + '.' +
      (VERIFIED ? '' : '\n' + t('Vie e orari sono da verificare: fanno fede i cartelli sul posto e le ordinanze della Polizia Locale.')),
    acts: [{ label: t('Vedi sulla mappa'), tab: 'citta', query: 'sezione=mappa&livello=mercato' }]
  };
}

function parkingReply(d: ChatData, now: Date): Reply {
  const soon = d.bans
    .filter((e) => e.status === 'published' && e.parkingBan === 'confirmed' && Date.parse(e.endsAt) > now.getTime() && Date.parse(e.startsAt) < now.getTime() + 7 * 86400_000)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .slice(0, 4);
  const m = nextMarket(now);
  const marketLine = t('Mercato del mercoledì ({d}): niente auto in {a}.', { d: lower(formatDay(m.date)), a: area().slice(0, 2).join(' e ') });
  const text = soon.length
    ? `${t('Divieti di sosta nei prossimi 7 giorni:')}\n${bullet(soon.map((e) => `${e.title} — ${formatSpan(e.startsAt, e.endsAt)}`))}\n\n${marketLine}`
    : `${t('Nessun divieto di sosta temporaneo segnalato nei prossimi 7 giorni.')}\n${marketLine}`;
  return { text, acts: [{ label: t('Sosta'), tab: 'sosta' }] };
}

function eventsReply(q: string, d: ChatData, now: Date): Reply {
  const day0 = startOfDay(now).getTime();
  let from = now.getTime(), to = day0 + 7 * 86400_000, label = t('nei prossimi 7 giorni');
  if (has(q, KW.tomorrow)) { from = day0 + 86400_000; to = day0 + 2 * 86400_000; label = t('domani'); }
  else if (has(q, KW.weekend)) {
    const sat = (6 - now.getDay() + 7) % 7;
    from = Math.max(now.getTime(), day0 + sat * 86400_000); to = day0 + (sat + 2) * 86400_000; label = t('nel fine settimana');
  } else if (has(q, KW.today)) { to = day0 + 86400_000; label = t('oggi'); }
  // prima ciò che inizia nel periodo, poi le mostre già in corso
  const list = d.events
    .filter((e) => Date.parse(e.end) >= from && Date.parse(e.start) < to)
    .map((e) => ({ e, running: Date.parse(e.start) < from - 86400_000 }))
    .sort((a, b) => Number(a.running) - Number(b.running) || a.e.start.localeCompare(b.e.start))
    .map((x) => x.e)
    .slice(0, 5);
  if (!list.length)
    return {
      text: d.events.length ? t('Non trovo eventi {w}. Il prossimo in programma: {e}.', { w: label, e: `${d.events[0].title} (${eventWhen(d.events[0])})` }) : t('Non ho la lista degli eventi: riprova quando sei online.'),
      acts: [{ label: t('Mappa degli eventi'), tab: 'citta', query: 'sezione=mappa&livello=eventi' }]
    };
  return {
    text: `${t('Eventi {w}:', { w: label })}\n${bullet(list.map((e) => `${e.title} — ${eventWhen(e)}${e.place ? ', ' + e.place.replace(/\s*74015.*$/, '') : ''}`))}`,
    acts: [{ label: t('Mappa degli eventi'), tab: 'citta', query: 'sezione=mappa&livello=eventi' }]
  };
}

function placesReply(q: string, d: ChatData, kind: 'mangiare' | 'bere'): Reply {
  let list = d.places.filter((p) => p.k === kind);
  const want = ['pizza', 'sushi', 'kebab', 'burger', 'gelat', 'pub', 'brace', 'pesce', 'seafood', 'vegan', 'caffe', 'coffee'].find((w) => q.includes(w));
  if (want) {
    const f = list.filter((p) => normalize(`${p.n} ${p.cu ?? ''} ${p.a}`).includes(want.replace('gelat', 'ice cream').replace('caffe', 'cafe')) || normalize(`${p.n} ${p.cu ?? ''}`).includes(want));
    if (f.length) list = f;
  }
  list = [...list].sort((a, b) => distanceKm(CENTRO, a) - distanceKm(CENTRO, b)).slice(0, 5);
  if (!list.length) return { text: t('Non ho locali di questo tipo nell’elenco.') };
  const head = kind === 'mangiare' ? t('Dove mangiare, vicino al centro:') : t('Bar e caffè vicino al centro:');
  return {
    text: `${head}\n${bullet(list.map((p) => `${p.n}${p.cu ? ` (${p.cu.split(';')[0].replace(/_/g, ' ')})` : ''}${p.addr ? ' — ' + p.addr : ''}`))}\n${t('Elenco da OpenStreetMap, può essere incompleto.')}`,
    acts: [{ label: t('Apri la mappa'), tab: 'citta', query: `sezione=mappa&livello=${kind}` }]
  };
}

function monumentReply(m: Monument): Reply {
  return {
    text: `${loc(m.name)}${m.era ? ` · ${loc(m.era)}` : ''}\n${firstSentences(loc(m.text))}`,
    acts: [{ label: t('Guida della città'), tab: 'citta', query: 'sezione=guida' }]
  };
}

function statsReply(d: ChatData): Reply {
  const { year, row, prev } = latest(d.stats);
  const month = new Date(year, row.m - 1, 1).toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
  const pct = (n: number) => n.toLocaleString(locale(), { maximumFractionDigits: 1 }) + '%';
  return {
    text: t('A {m} Martina Franca ha fatto il {p} di raccolta differenziata.', { m: month, p: pct(row.rd) }) +
      (prev ? ' ' + t('Un anno prima era il {p}.', { p: pct(prev.rd) }) : ''),
    acts: [{ label: t('Numeri'), tab: 'citta', query: 'sezione=numeri' }]
  };
}

function contactsReply(q: string): Reply {
  if (has(q, ['ingombrant', 'bulky', 'sperrmull', 'mobili', 'materass', 'elettrodomestic']))
    return { text: t('Ingombranti: ritiro gratuito a domicilio su prenotazione con GIAL, numero verde {n} (da cellulare {m}). Oppure portali al Centro Comunale di Raccolta.', { n: CONTACTS.gialGreenLabel, m: CONTACTS.gialMobileLabel }), acts: [{ label: t('Contatti'), tab: 'contatti' }] };
  if (has(q, ['segnal', 'abbandon', 'report', 'melden', 'dump']))
    return { text: t('Per segnalare un abbandono di rifiuti scrivi al Corpo Ambientale Nazionale su WhatsApp: {n}. Manda una foto e la posizione.', { n: CONTACTS.canPhoneLabel }), acts: [{ label: t('Contatti'), tab: 'contatti' }] };
  return {
    text: bullet([
      t('CAN Martina Franca (WhatsApp): {n}', { n: CONTACTS.canPhoneLabel }),
      t('GIAL numero verde: {n}', { n: CONTACTS.gialGreenLabel }),
      t('Polizia Locale, centrale operativa: {n}', { n: CONTACTS.policeOpsLabel })
    ]),
    acts: [{ label: t('Contatti'), tab: 'contatti' }]
  };
}

export function helpReply(): Reply {
  return {
    text: t('Sono Murgio! Funziono anche senza internet. Puoi chiedermi:') + '\n' + bullet([
      t('cosa esporre stasera, o quando passa la plastica'),
      t('dove si butta un rifiuto (es. “dove butto le pile?”)'),
      t('quando c’è il mercato e dove non parcheggiare'),
      t('che eventi ci sono questo fine settimana'),
      t('dove mangiare o prendere un caffè'),
      t('un monumento (es. “Palazzo Ducale”)'),
      t('i numeri utili e la raccolta differenziata')
    ])
  };
}

export const SUGGESTIONS = ['Cosa espongo stasera?', 'Quando passa la plastica?', 'Dove butto le pile?', 'Quando c’è il mercato?', 'Eventi questo weekend', 'Dove mangiare?'];

export function answer(raw: string, d: ChatData): Reply {
  const now = d.now ?? new Date();
  const q = normalize(raw);
  if (!q) return helpReply();

  if (has(q, KW.wasteQ)) return wasteReply(q, now) ?? { text: t('Non lo trovo nel rifiutologo. Prova a cercarlo in Rifiuti, o chiedi al CAN su WhatsApp.'), acts: [{ label: t('Rifiutologo'), tab: 'rifiuti' }] };
  if (has(q, KW.market)) return marketReply(now);
  if (has(q, KW.parking)) return parkingReply(d, now);

  const frac = FRACTION_WORDS.find(([, w]) => has(q, w))?.[0];
  if (frac && (has(q, KW.when) || q.split(' ').length <= 3)) return fractionReply(frac, now);
  if (has(q, KW.events)) return eventsReply(q, d, now);
  if (has(q, KW.pickup)) return pickupReply(q, now);
  if (has(q, KW.eat)) return placesReply(q, d, 'mangiare');
  if (has(q, KW.drink)) return placesReply(q, d, 'bere');
  if (has(q, KW.stats)) return statsReply(d);
  if (has(q, KW.contacts)) return contactsReply(q);

  const mon = findMonument(q);
  if (mon) return monumentReply(mon);
  if (has(q, KW.sights))
    return {
      text: t('Da non perdere:') + '\n' + bullet(MONUMENTS.slice(0, 5).map((m) => loc(m.name))) + '\n' + t('Nella Guida trovi tutti i luoghi e “Cosa sto guardando?”.'),
      acts: [{ label: t('Guida della città'), tab: 'citta', query: 'sezione=guida' }]
    };

  if (has(q, KW.thanks)) return { text: t('Figurati! Se ti serve altro, sono qui.') };
  if (has(q, KW.greet) && q.split(' ').length <= 3) return helpReply();
  if (has(q, KW.help)) return helpReply();

  // ultima prova: una parola sola potrebbe essere un rifiuto ("pile", "bottiglia")
  if (q.split(' ').length <= 3) {
    const w = wasteReply(q, now);
    if (w) return w;
  }
  return { text: t('Non ho capito bene. Prova a chiedermi in un altro modo, ad esempio:') + '\n' + bullet(SUGGESTIONS.slice(0, 4).map((s) => t(s))) };
}
