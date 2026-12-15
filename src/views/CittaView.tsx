import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icon.tsx';
import { Sheet, toast } from '../components/ui.tsx';
import { MONUMENTS, MONUMENT_BY_ID, KIND_LABEL, type Monument } from '../data/monuments.ts';
import {
  COMUNE_AMBIENTE_URL, ORP_URL, distanceKm, latest, shrinkPhoto, useAmbiente, useStats, yearTotals,
  type AmbienteItem, type StatsData
} from '../lib/citta.ts';
import { getLang, loc, locale, t } from '../lib/i18n.ts';
import { askCompassPermission, pickTarget, useCompass, useWatchPosition } from '../lib/pointing.ts';

export type CittaSection = 'guida' | 'mappa' | 'ambiente' | 'numeri';
const MappaSection = lazy(() => import('./MappaSection.tsx'));

const MONTHS = () => Array.from({ length: 12 }, (_, i) => new Date(2026, i, 1).toLocaleDateString(locale(), { month: 'long' }));
const MONTHS_SHORT = () => Array.from({ length: 12 }, (_, i) => new Date(2026, i, 1).toLocaleDateString(locale(), { month: 'narrow' }));
const pct = (n: number, digits = 1) => n.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits }) + '%';
const tonnes = (kg: number) => Math.round(kg / 1000).toLocaleString(locale()) + ' t';
const day = (iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Date(iso).toLocaleDateString(locale(), { timeZone: 'Europe/Rome', ...opts });

export function CittaView({ initial }: { initial?: string | null }) {
  const params = new URLSearchParams(location.search);
  const [sec, setSec] = useState<CittaSection>(
    initial === 'ambiente' || initial === 'numeri' || initial === 'mappa' ? initial : initial === 'eventi' ? 'mappa' : 'guida'
  );
  const pick = (s: CittaSection) => {
    setSec(s);
    history.replaceState(null, '', `/?tab=citta&sezione=${s}`);
  };
  return (
    <div className="stack fade-in">
      <div>
        <h1 className="page-title">{t('Città')}</h1>
        <p className="muted" style={{ margin: '4px 0 0' }}>{t('Cosa vedere a Martina Franca, la mappa di eventi e locali, gli appuntamenti per l’ambiente e i numeri della raccolta.')}</p>
      </div>
      <div className="segmented" role="group" aria-label={t('Sezione')}>
        <button aria-pressed={sec === 'guida'} onClick={() => pick('guida')}>{t('Guida')}</button>
        <button aria-pressed={sec === 'mappa'} onClick={() => pick('mappa')}>{t('Mappa')}</button>
        <button aria-pressed={sec === 'ambiente'} onClick={() => pick('ambiente')}>{t('Ambiente')}</button>
        <button aria-pressed={sec === 'numeri'} onClick={() => pick('numeri')}>{t('Numeri')}</button>
      </div>
      {sec === 'guida' && <Guida />}
      {sec === 'mappa' && (
        <Suspense fallback={<div className="glass card muted">{t('Carico la mappa…')}</div>}>
          <MappaSection initial={params.get('livello') ?? (initial === 'eventi' ? 'eventi' : null)} />
        </Suspense>
      )}
      {sec === 'ambiente' && <Ambiente />}
      {sec === 'numeri' && <Numeri />}
    </div>
  );
}

// =================================================================== Guida

function Guida() {
  const [open, setOpen] = useState<Monument | null>(null);
  const [here, setHere] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [photoOn, setPhotoOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [guess, setGuess] = useState<{ m: Monument | null; reason: string; confidence: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch('/api/citta/guida').then((r) => r.json()).then((d: { photo: boolean }) => setPhotoOn(d.photo)).catch(() => setPhotoOn(false));
  }, []);

  const list = useMemo(() => {
    const withDist = MONUMENTS.map((m) => ({ m, d: here && m.lat != null ? distanceKm(here, { lat: m.lat, lon: m.lon! }) : null }));
    if (here) withDist.sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9));
    return withDist;
  }, [here]);

  function locate() {
    if (!('geolocation' in navigator)) return toast(t('Posizione non disponibile su questo dispositivo'), 'warn');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setHere({ lat: p.coords.latitude, lon: p.coords.longitude }); setLocating(false); },
      () => { setLocating(false); toast(t('Non riesco a leggere la posizione'), 'warn'); },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 }
    );
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setGuess(null);
    try {
      const image = await shrinkPhoto(file);
      const r = await fetch('/api/citta/riconosci', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image, lang: getLang() }) });
      const d = (await r.json()) as { id?: string | null; reason?: string; confidence?: string; error?: string };
      if (!r.ok) throw new Error(r.status === 429 ? t('Troppe foto in poco tempo: riprova più tardi.') : t('Riconoscimento non riuscito, riprova.'));
      const m = d.id ? MONUMENT_BY_ID.get(d.id) ?? null : null;
      setGuess({ m, reason: d.reason ?? '', confidence: d.confidence ?? 'bassa' });
      if (m && d.confidence !== 'bassa') setOpen(m);
    } catch (err) {
      toast(navigator.onLine ? (err as Error).message : t('Serve la connessione per riconoscere una foto.'), 'warn');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <>
      <Pointer onOpen={setOpen} />

      {photoOn && (
        <div className="glass card">
          <h2 style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Icon name="sparkle" /> {t('Riconosci da una foto')}</h2>
          <p className="small muted">{t('Serve internet: la foto viene ridotta, inviata al nostro server e analizzata da un servizio di intelligenza artificiale (Anthropic). Non la conserviamo.')}</p>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void onPhoto(e.target.files?.[0])} />
          <button className="btn plain" disabled={busy} onClick={() => fileRef.current?.click()}>
            <Icon name="sparkle" size={18} /> {busy ? t('Riconosco…') : t('Scatta o scegli una foto')}
          </button>
          {guess && (
            <div className="note" style={{ marginTop: 12 }}>
              <Icon name="info" />
              <span>
                {guess.m
                  ? <>{guess.confidence === 'bassa' ? t('Forse è') : t('Sembra')} <button className="linklike" onClick={() => setOpen(guess.m)}>{loc(guess.m.name)}</button>. {guess.reason}</>
                  : <>{t('Non l’ho riconosciuto tra i luoghi della guida.')} {guess.reason}</>}
              </span>
            </div>
          )}
        </div>
      )}

      <div className="row-head">
        <div className="section-label" style={{ margin: 0 }}>{t('Tutti i luoghi')}</div>
        <button className="btn plain sm" disabled={locating} onClick={locate}><Icon name="locate" size={16} /> {locating ? t('Cerco…') : t('Ordina per distanza')}</button>
      </div>
      <div className="glass list">
        {list.map(({ m, d }) => (
          <button key={m.id} className="row" onClick={() => setOpen(m)}>
            <span className="grow">
              <span className="title">{loc(m.name)}</span>
              <span className="detail">{loc(KIND_LABEL[m.kind])}{m.era ? ` · ${loc(m.era)}` : ''}</span>
            </span>
            {d != null && <span className="trail small muted">{d < 1 ? `${Math.round(d * 1000)} m` : `${d.toLocaleString(locale(), { maximumFractionDigits: 1 })} km`}</span>}
            <Icon name="chevron" size={16} />
          </button>
        ))}
      </div>
      <p className="small muted" style={{ margin: '0 4px' }}>{t('Mappe © OpenStreetMap. Testi a cura dell’app, liberamente tratti da Wikipedia e dalle schede del Comune.')}</p>

      {open && <MonumentSheet m={open} onClose={() => setOpen(null)} />}
    </>
  );
}

const fmtDist = (m: number) => (m < 1000 ? `${Math.round(m / 5) * 5} m` : `${(m / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 })} km`);
const CENTRO = { lat: 40.7055, lon: 17.3366 };

/** "Cosa sto guardando?": GPS + bussola, funziona senza connessione. */
function Pointer({ onOpen }: { onOpen: (m: Monument) => void }) {
  const [on, setOn] = useState(false);
  const { pos, error } = useWatchPosition(on);
  const { heading, status } = useCompass(on);
  const pick = pos ? pickTarget(pos, status === 'on' ? heading : null) : null;
  const far = pos ? distanceKm(pos, CENTRO) > 3 : false;
  const target = pick?.target ?? null;

  async function start() {
    await askCompassPermission(); // su iPhone va chiesto dentro il tocco; senza bussola si usa la sola posizione
    setOn(true);
  }

  let body: React.ReactNode;
  if (!on) {
    body = (
      <>
        <p className="small muted">{t('Punta il telefono verso una chiesa, un palazzo o una porta del centro: ti diciamo cos’è e la sua storia. Usa GPS e bussola, funziona anche senza internet.')}</p>
        <button className="btn" onClick={() => void start()}><Icon name="compass" size={18} /> {t('Inquadra un monumento')}</button>
      </>
    );
  } else if (error) {
    body = <p className="small muted">{error === 'denied' ? t('Per usare la guida serve il permesso alla posizione: attivalo dalle impostazioni del browser.') : t('Non riesco a leggere la posizione')}</p>;
  } else if (!pos) {
    body = <p className="small muted">{t('Cerco la tua posizione…')}</p>;
  } else if (far) {
    body = <p className="small muted">{t('Funziona nel centro di Martina Franca. Quando ci sei, punta il telefono verso un edificio. Intanto puoi sfogliare i luoghi qui sotto.')}</p>;
  } else if (!pick!.nearby.length) {
    body = <p className="small muted">{t('Nessun luogo della guida qui intorno. Avvicinati al centro storico o scegli dall’elenco.')}</p>;
  } else {
    const ahead = target && target.off != null ? Math.round(target.off) : null;
    body = (
      <>
        {target ? (
          <button className="pointer-hit" onClick={() => onOpen(target.m)}>
            <span className="pointer-arrow" aria-hidden style={{ transform: `rotate(${ahead ?? 0}deg)` }}><Icon name="arrow" size={22} /></span>
            <span className="grow">
              <span className="small muted">{status === 'on' ? (target.dist <= 20 ? t('Sei davanti a') : t('Stai guardando')) : t('Il più vicino')}</span>
              <span className="pointer-name">{loc(target.m.name)}</span>
              <span className="small muted">{loc(KIND_LABEL[target.m.kind])} · {fmtDist(target.dist)}</span>
            </span>
            <Icon name="chevron" size={16} />
          </button>
        ) : (
          <p className="small muted">{t('Ruota lentamente il telefono verso l’edificio che vuoi conoscere.')}</p>
        )}
        {status === 'none' && <p className="small muted" style={{ margin: '8px 0 0' }}>{t('Questo telefono non ci dà la bussola: ti mostriamo il luogo più vicino.')}</p>}
        {pos.acc > 40 && <p className="small muted" style={{ margin: '8px 0 0' }}>{t('Il GPS è poco preciso qui (±{m} m): il risultato potrebbe sbagliare edificio.', { m: Math.round(pos.acc) })}</p>}
        <div className="chips wrap" style={{ marginTop: 10 }}>
          {pick!.nearby.filter((x) => x.m !== target?.m).slice(0, 4).map((x) => (
            <button key={x.m.id} className="chip" onClick={() => onOpen(x.m)}>{loc(x.m.name)} · {fmtDist(x.dist)}</button>
          ))}
        </div>
      </>
    );
  }

  return (
    <div className="glass card">
      <div className="row-head">
        <h2 style={{ display: 'flex', gap: 8, alignItems: 'center', margin: 0 }}><Icon name="compass" /> {t('Cosa sto guardando?')}</h2>
        {on && <button className="btn plain sm" onClick={() => setOn(false)}>{t('Ferma')}</button>}
      </div>
      <div style={{ marginTop: 8 }}>{body}</div>
    </div>
  );
}

function MonumentSheet({ m, onClose }: { m: Monument; onClose: () => void }) {
  const dest = m.lat != null ? `${m.lat},${m.lon}` : encodeURIComponent(`${m.name.it}, Martina Franca`);
  return (
    <Sheet title={loc(m.name)} onClose={onClose}>
      <p className="small muted" style={{ marginTop: 0 }}>{loc(KIND_LABEL[m.kind])}{m.era ? ` · ${loc(m.era)}` : ''}</p>
      <p style={{ lineHeight: 1.6 }}>{loc(m.text)}</p>
      <div className="btn-row">
        <a className="btn" href={`https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=walking`} target="_blank" rel="noopener">
          <Icon name="map" size={18} /> {t('Indicazioni a piedi')}
        </a>
        {m.wiki && (
          <a className="btn plain" href={m.wiki} target="_blank" rel="noopener">
            <Icon name="external" size={18} /> {t('Wikipedia')}
          </a>
        )}
      </div>
    </Sheet>
  );
}

// =================================================================== Ambiente

function Ambiente() {
  const { data, offline } = useAmbiente();
  const now = Date.now();
  const upcoming = data.items.filter((i) => i.type === 'event' && i.end && Date.parse(i.end) >= now).sort((a, b) => Date.parse(a.start!) - Date.parse(b.start!));
  const rest = data.items
    .filter((i) => !upcoming.includes(i))
    .sort((a, b) => Date.parse(b.start ?? b.published) - Date.parse(a.start ?? a.published));

  return (
    <>
      <div className="glass card">
        <h2>{t('In programma')}</h2>
        {upcoming.length ? (
          <div className="list flush">
            {upcoming.map((i) => <AmbienteRow key={i.id} i={i} />)}
          </div>
        ) : (
          <p className="small muted" style={{ margin: 0 }}>
            {t('Al momento il Comune non ha pubblicato eventi ambientali in programma. Qui sotto trovi le ultime notizie su ambiente e rifiuti.')}
          </p>
        )}
      </div>

      {offline && (
        <div className="note"><Icon name="info" /><span>{t('Sei offline: mostriamo le ultime notizie salvate.')}</span></div>
      )}

      <div className="glass card">
        <h2>{t('Notizie dal Comune')}</h2>
        {getLang() !== 'it' && <p className="small muted">{t('Le notizie sono pubblicate dal Comune in italiano.')}</p>}
        {rest.length ? (
          <div className="list flush">{rest.slice(0, 20).map((i) => <AmbienteRow key={i.id} i={i} />)}</div>
        ) : (
          <p className="small muted">{t('Carico le notizie…')}</p>
        )}
        <a className="btn plain sm" style={{ marginTop: 12 }} href={COMUNE_AMBIENTE_URL} target="_blank" rel="noopener">
          <Icon name="external" size={16} /> {t('Tutto su ambiente e rifiuti sul sito del Comune')}
        </a>
      </div>
      <p className="small muted" style={{ margin: '0 4px' }}>
        {t('Fonte: sito istituzionale del Comune di Martina Franca, argomento “Gestione dell’ambiente”.')}
        {data.updatedAt ? ' ' + t('Aggiornato al {d}.', { d: day(data.updatedAt, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) }) : ''}
      </p>
    </>
  );
}

function AmbienteRow({ i }: { i: AmbienteItem }) {
  const when = i.start
    ? `${day(i.start, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${day(i.start, { hour: '2-digit', minute: '2-digit' })}`
    : day(i.published);
  return (
    <a className="row" href={i.url} target="_blank" rel="noopener">
      <span className="grow">
        {i.type === 'event' && <span className="cat-badge" style={{ alignSelf: 'flex-start', marginBottom: 4 }}>{t('Evento')}</span>}
        <span className="title">{i.title}</span>
        <span className="detail">{when}{i.place ? ` · ${i.place}` : ''}</span>
        {i.abstract && <span className="detail" style={{ marginTop: 4 }}>{i.abstract}</span>}
      </span>
      <Icon name="external" size={16} />
    </a>
  );
}

// =================================================================== Numeri

function Numeri() {
  const { data } = useStats();
  const years = Object.keys(data.comune).sort();
  const [year, setYear] = useState(years.at(-1)!);
  const { year: ly, row, prev } = latest(data);
  const months = MONTHS();
  const delta = prev ? row.rd - prev.rd : null;
  const pugliaLast = data.puglia[String(ly)];

  return (
    <>
      <div className="glass card stat-hero">
        <div className="eyebrow">{t('Raccolta differenziata a Martina Franca')} · {months[row.m - 1]} {ly}</div>
        <div className="stat-big">{pct(row.rd)}</div>
        <p className="small" style={{ margin: 0 }}>
          {delta != null && (
            <>{t('{d} punti rispetto a {m} {y}', { d: (delta >= 0 ? '+' : '−') + Math.abs(delta).toLocaleString(locale(), { maximumFractionDigits: 1 }), m: months[row.m - 1], y: ly - 1 })}. </>
          )}
          {pugliaLast != null && t('Media della Puglia nel {y}: {p}.', { y: ly, p: pct(pugliaLast) })}
        </p>
        <p className="small muted" style={{ margin: '6px 0 0' }}>
          {t('Ogni abitante ha prodotto in media {kg} kg di rifiuti nel mese.', { kg: row.pc.toLocaleString(locale(), { maximumFractionDigits: 1 }) })}
        </p>
      </div>

      <div className="glass card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0 }}>{t('Mese per mese')}</h2>
          <div className="segmented sm" role="group" aria-label={t('Anno')}>
            {years.map((y) => <button key={y} aria-pressed={y === year} onClick={() => setYear(y)}>{y}</button>)}
          </div>
        </div>
        <MonthBars data={data} year={year} />
      </div>

      <div className="glass card">
        <h2>{t('Anno per anno')}</h2>
        <table className="stat-table">
          <thead>
            <tr><th>{t('Anno')}</th><th>{t('Differenziata')}</th><th>{t('Rifiuti totali')}</th><th>{t('Puglia')}</th></tr>
          </thead>
          <tbody>
            {[...years].reverse().map((y) => {
              const tt = yearTotals(data.comune[y]);
              return (
                <tr key={y}>
                  <td>{y}{tt.months < 12 ? <span className="muted small"> ({t('{n} mesi', { n: tt.months })})</span> : null}</td>
                  <td><b>{pct(tt.rd)}</b></td>
                  <td>{tonnes(tt.tot)}</td>
                  <td>{data.puglia[y] != null ? pct(data.puglia[y]) : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="small muted" style={{ margin: '10px 0 0' }}>
          {t('Fonte: Osservatorio Regionale Rifiuti della Regione Puglia, dati comunicati dal Comune e validati.')}{' '}
          <a href={ORP_URL} target="_blank" rel="noopener">{t('Vedi i dati ufficiali')}</a>
          {data.source === 'snapshot' ? ' · ' + t('Dati salvati nell’app: collegati per aggiornarli.') : ''}
        </p>
      </div>
    </>
  );
}

/** Barre mensili della % di differenziata, con linea di riferimento per la media regionale. */
function MonthBars({ data, year }: { data: StatsData; year: string }) {
  const rows = data.comune[year] ?? [];
  const short = MONTHS_SHORT();
  const long = MONTHS();
  const [sel, setSel] = useState<number | null>(null);
  const lo = 40, hi = 90; // scala 40–90%: le differenze tra mesi restano leggibili
  const y = (v: number) => 100 - ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * 100;
  const reg = data.puglia[year];
  const shown = sel != null ? rows.find((r) => r.m === sel) : rows.at(-1);
  return (
    <div className="bars-wrap">
      <p className="small" style={{ minHeight: 20, margin: '10px 0 6px' }}>
        {shown && <><b>{long[shown.m - 1]} {year}: {pct(shown.rd)}</b> <span className="muted">· {tonnes(shown.dif)} {t('differenziati')}, {tonnes(shown.ind)} {t('indifferenziati')}</span></>}
      </p>
      <div className="bars" role="img" aria-label={t('Percentuale di raccolta differenziata per mese nel {y}', { y: year })}>
        <div className="bars-grid" aria-hidden="true">
          {[90, 80, 70, 60, 50].map((g) => <span key={g} style={{ top: `${y(g)}%` }}>{g}%</span>)}
          {reg != null && <i className="bars-ref" style={{ top: `${y(reg)}%` }}><em>{t('Puglia')} {pct(reg, 0)}</em></i>}
        </div>
        {Array.from({ length: 12 }, (_, i) => {
          const r = rows.find((x) => x.m === i + 1);
          return (
            <button
              key={i}
              className="bar"
              aria-pressed={sel === i + 1}
              disabled={!r}
              aria-label={r ? `${long[i]}: ${pct(r.rd)}` : `${long[i]}: ${t('dato non ancora disponibile')}`}
              onMouseEnter={() => r && setSel(i + 1)}
              onFocus={() => r && setSel(i + 1)}
              onClick={() => r && setSel(i + 1)}
            >
              {r && <span className="bar-fill" style={{ top: `${y(r.rd)}%` }} />}
              <span className="bar-label">{short[i]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
