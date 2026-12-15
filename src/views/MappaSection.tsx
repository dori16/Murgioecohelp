/** Mappa della città: eventi del Comune, locali (OpenStreetMap) e area del mercato. Caricata solo quando serve. */
import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Icon } from '../components/Icon.tsx';
import { toast } from '../components/ui.tsx';
import { distanceKm, useEventi, useLuoghi, type CityEvent, type Place, type PlaceKind } from '../lib/citta.ts';
import { area, CENTER as MARKET, LINES, VERIFIED, nextMarket } from '../lib/mercato.ts';
import { formatDay } from '../lib/schedule.ts';
import { locale, lower, t } from '../lib/i18n.ts';

export type Layer = 'eventi' | PlaceKind | 'mercato';
export const LAYERS: Layer[] = ['eventi', 'mangiare', 'bere', 'svago', 'mercato'];
const COLOR: Record<Layer, string> = { eventi: '#bf5af2', mangiare: '#ff375f', bere: '#0a84ff', svago: '#30d158', mercato: '#ff9f0a' };
const LABEL: Record<Layer, string> = { eventi: 'Eventi', mangiare: 'Mangiare', bere: 'Bar e caffè', svago: 'Cinema e locali', mercato: 'Mercato' };
const CITY = { lat: 40.7055, lon: 17.3366 };
const WINDOW_DAYS = 30;

type Pick = { kind: 'eventi'; events: CityEvent[] } | { kind: 'place'; place: Place } | { kind: 'mercato' };

const when = (e: CityEvent) => {
  const s = new Date(e.start), en = new Date(e.end);
  const otherYear = s.getFullYear() !== en.getFullYear() || s.getFullYear() !== new Date().getFullYear();
  const d = (x: Date) =>
    x.toLocaleDateString(locale(), { timeZone: 'Europe/Rome', weekday: 'short', day: 'numeric', month: 'short', ...(otherYear && { year: 'numeric' }) });
  const h = (x: Date) => x.toLocaleTimeString(locale(), { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' });
  const multi = en.getTime() - s.getTime() > 20 * 3600_000;
  if (multi) return t('dal {a} al {b}', { a: d(s), b: d(en) });
  const time = h(s);
  return time === '00:00' ? d(s) : `${d(s)} · ${time}`;
};
const cuisine = (p: Place) => p.cu?.split(';').map((c) => c.replace(/_/g, ' ').trim()).join(', ');
const AMENITY: Record<string, string> = {
  restaurant: 'Ristorante', fast_food: 'Pizzeria e rosticceria', cafe: 'Caffè', bar: 'Bar', pub: 'Pub', ice_cream: 'Gelateria',
  biergarten: 'Birreria', cinema: 'Cinema', theatre: 'Teatro', nightclub: 'Discoteca', arts_centre: 'Centro culturale'
};

export function MappaSection({ initial }: { initial?: string | null }) {
  const eventi = useEventi();
  const luoghi = useLuoghi();
  const [on, setOn] = useState<Layer[]>(() => {
    const l = (initial ?? '').split(',').filter((x): x is Layer => LAYERS.includes(x as Layer));
    return l.length ? l : ['eventi', 'mercato'];
  });
  const [allDates, setAllDates] = useState(false);
  const [pick, setPick] = useState<Pick | null>(initial === 'mercato' ? { kind: 'mercato' } : null);
  const [here, setHere] = useState<{ lat: number; lon: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const group = useRef<L.LayerGroup | null>(null);
  const meMarker = useRef<L.CircleMarker | null>(null);

  const events = useMemo(() => {
    const now = Date.now(), until = now + WINDOW_DAYS * 86400_000;
    return eventi.data.items
      .filter((e) => Date.parse(e.end) >= now && (allDates || Date.parse(e.start) <= until))
      // le mostre già in corso da giorni vanno in fondo: prima ciò che sta per iniziare
      .map((e) => ({ e, running: Date.parse(e.start) < now - 86400_000 }))
      .sort((a, b) => Number(a.running) - Number(b.running) || a.e.start.localeCompare(b.e.start))
      .map((x) => x.e);
  }, [eventi.data, allDates]);

  // gli eventi nello stesso punto diventano un solo segnaposto
  const eventSpots = useMemo(() => {
    const m = new Map<string, CityEvent[]>();
    for (const e of events) {
      if (e.lat == null || e.lon == null) continue;
      const k = `${e.lat.toFixed(4)},${e.lon.toFixed(4)}`;
      m.set(k, [...(m.get(k) ?? []), e]);
    }
    return [...m.values()];
  }, [events]);

  const places = useMemo(() => luoghi.data.places.filter((p) => on.includes(p.k)), [luoghi.data, on]);

  useEffect(() => {
    if (!box.current || map.current) return;
    const m = L.map(box.current, { zoomControl: false, attributionControl: true }).setView([CITY.lat, CITY.lon], 15);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>'
    }).addTo(m);
    L.control.zoom({ position: 'topleft' }).addTo(m);
    group.current = L.layerGroup().addTo(m);
    map.current = m;
    if (initial === 'mercato') m.setView([MARKET.lat, MARKET.lon], 17);
    return () => { m.remove(); map.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const g = group.current;
    if (!g) return;
    g.clearLayers();
    const dot = (lat: number, lon: number, layer: Layer, label: string, onClick: () => void, big = false) =>
      L.circleMarker([lat, lon], { radius: big ? 10 : 7, color: '#fff', weight: 2, fillColor: COLOR[layer], fillOpacity: 1 })
        .bindTooltip(label, { direction: 'top', offset: [0, -6] })
        .on('click', onClick)
        .addTo(g);
    if (on.includes('mercato')) {
      for (const line of LINES) L.polyline(line, { color: COLOR.mercato, weight: 7, opacity: 0.75 }).on('click', () => setPick({ kind: 'mercato' })).addTo(g);
      dot(MARKET.lat, MARKET.lon, 'mercato', t('Mercato settimanale'), () => setPick({ kind: 'mercato' }), true);
    }
    for (const p of places) dot(p.lat, p.lon, p.k, p.n, () => setPick({ kind: 'place', place: p }));
    if (on.includes('eventi'))
      for (const spot of eventSpots)
        dot(spot[0].lat!, spot[0].lon!, 'eventi', spot.length > 1 ? t('{n} eventi', { n: spot.length }) : spot[0].title, () => setPick({ kind: 'eventi', events: spot }), spot.length > 1);
  }, [on, places, eventSpots]);

  useEffect(() => {
    if (!map.current) return;
    meMarker.current?.remove();
    if (here) meMarker.current = L.circleMarker([here.lat, here.lon], { radius: 8, color: '#fff', weight: 3, fillColor: '#007aff', fillOpacity: 1 }).addTo(map.current);
  }, [here]);

  const toggle = (l: Layer) => setOn((cur) => (cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l]));

  function locate() {
    if (!('geolocation' in navigator)) return toast(t('Posizione non disponibile su questo dispositivo'), 'warn');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const pos = { lat: p.coords.latitude, lon: p.coords.longitude };
        setHere(pos);
        if (distanceKm(pos, CITY) < 6) map.current?.setView([pos.lat, pos.lon], 16);
        else toast(t('Sei lontano da Martina Franca: la mappa resta sul centro'), 'info');
      },
      () => toast(t('Non riesco a leggere la posizione'), 'warn'),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 }
    );
  }

  const focus = (lat: number, lon: number, p: Pick) => {
    setPick(p);
    map.current?.setView([lat, lon], Math.max(map.current.getZoom(), 17));
    box.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const dist = (lat?: number, lon?: number) =>
    here && lat != null && lon != null ? ` · ${Math.round(distanceKm(here, { lat, lon: lon }) * 1000).toLocaleString(locale())} m` : '';

  const listPlaces = useMemo(
    () => (here ? [...places].sort((a, b) => distanceKm(here, a) - distanceKm(here, b)) : places),
    [places, here]
  );

  return (
    <div className="stack">
      <div className="chips" role="group" aria-label={t('Cosa mostrare')}>
        {LAYERS.map((l) => (
          <button key={l} className="chip" aria-pressed={on.includes(l)} onClick={() => toggle(l)} style={{ ['--c' as string]: COLOR[l] }}>
            <span className="map-dot" style={{ background: COLOR[l] }} />
            {t(LABEL[l])}
          </button>
        ))}
      </div>

      <div className="map-wrap glass">
        <div ref={box} className="map-box" role="region" aria-label={t('Mappa di Martina Franca')} />
        <button className="icon-btn map-locate" onClick={locate} aria-label={t('La mia posizione')}>
          <Icon name="pin" size={18} />
        </button>
      </div>

      {pick && (
        <div className="glass card fade-in">
          {pick.kind === 'mercato' && (
            <>
              <div className="small" style={{ color: COLOR.mercato, fontWeight: 600 }}>{t('Mercato settimanale')}</div>
              <h3 style={{ margin: '2px 0 6px' }}>{t('Ogni mercoledì mattina · prossimo {d}', { d: lower(formatDay(nextMarket().date)) })}</h3>
              <p style={{ margin: 0 }}>{t('Nell’area del mercato non si può parcheggiare:')} <b>{area().join(', ')}</b>.</p>
              {!VERIFIED && <p className="small muted" style={{ margin: '8px 0 0' }}>{t('Vie e orari sono da verificare: fanno fede i cartelli sul posto e le ordinanze della Polizia Locale.')}</p>}
            </>
          )}
          {pick.kind === 'place' && (
            <>
              <div className="small" style={{ color: COLOR[pick.place.k], fontWeight: 600 }}>{t(AMENITY[pick.place.a] ?? LABEL[pick.place.k])}</div>
              <h3 style={{ margin: '2px 0 6px' }}>{pick.place.n}</h3>
              <div className="small muted" style={{ display: 'grid', gap: 4 }}>
                {pick.place.addr && <span>{pick.place.addr}{dist(pick.place.lat, pick.place.lon)}</span>}
                {pick.place.cu && <span>{cuisine(pick.place)}</span>}
                {pick.place.oh && <span>{t('Orari')}: {pick.place.oh}</span>}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                <a className="btn sm" href={`https://www.google.com/maps/dir/?api=1&destination=${pick.place.lat},${pick.place.lon}`} target="_blank" rel="noreferrer">
                  <Icon name="map" size={16} />{t('Indicazioni')}
                </a>
                {pick.place.tel && <a className="btn sm plain" href={`tel:${pick.place.tel.replace(/\s/g, '')}`}><Icon name="phone" size={16} />{t('Chiama')}</a>}
                {pick.place.web && /^https?:\/\//.test(pick.place.web) && <a className="btn sm plain" href={pick.place.web} target="_blank" rel="noreferrer">{t('Sito')}</a>}
              </div>
            </>
          )}
          {pick.kind === 'eventi' && (
            <div className="stack" style={{ gap: 12 }}>
              {pick.events.map((e) => (
                <div key={e.id}>
                  <div className="small" style={{ color: COLOR.eventi, fontWeight: 600 }}>{when(e)}</div>
                  <h3 style={{ margin: '2px 0 4px' }}>{e.title}</h3>
                  {e.place && <div className="small muted">{e.place}{dist(e.lat, e.lon)}</div>}
                  {e.abstract && <p className="small" style={{ margin: '6px 0 0' }}>{e.abstract}</p>}
                  <a className="small" href={e.url} target="_blank" rel="noreferrer">{t('Dettagli sul sito del Comune')}</a>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {on.includes('eventi') && (
        <>
          <div className="row-head">
            <div className="section-label">{allDates ? t('Tutti gli eventi in programma') : t('Eventi nei prossimi {n} giorni', { n: WINDOW_DAYS })}</div>
            <button className="btn sm plain" onClick={() => setAllDates((v) => !v)}>{allDates ? t('Solo prossimi') : t('Mostra tutti')}</button>
          </div>
          <div className="glass list">
            {events.length === 0 && <div className="row muted">{eventi.offline ? t('Eventi non disponibili offline.') : t('Nessun evento in programma.')}</div>}
            {events.map((e) => (
              <button key={e.id} className="row" onClick={() => (e.lat != null ? focus(e.lat, e.lon!, { kind: 'eventi', events: [e] }) : setPick({ kind: 'eventi', events: [e] }))}>
                <span className="map-dot" style={{ background: COLOR.eventi }} />
                <span className="grow">
                  <span className="title">{e.title}</span>
                  <span className="small muted" style={{ display: 'block' }}>{when(e)}{e.place ? ` · ${e.place}` : ''}</span>
                </span>
                <Icon name="chevron" size={16} />
              </button>
            ))}
          </div>
          <p className="small muted" style={{ margin: 0 }}>{t('Eventi dal sito del Comune di Martina Franca.')}</p>
        </>
      )}

      {listPlaces.length > 0 && (
        <>
          <div className="row-head">
            <div className="section-label">{t('Locali')} · {listPlaces.length}</div>
            {!here && <button className="btn sm plain" onClick={locate}>{t('Ordina per distanza')}</button>}
          </div>
          <div className="glass list">
            {listPlaces.slice(0, 60).map((p) => (
              <button key={p.id} className="row" onClick={() => focus(p.lat, p.lon, { kind: 'place', place: p })}>
                <span className="map-dot" style={{ background: COLOR[p.k] }} />
                <span className="grow">
                  <span className="title">{p.n}</span>
                  <span className="small muted" style={{ display: 'block' }}>
                    {t(AMENITY[p.a] ?? LABEL[p.k])}{p.cu ? ` · ${cuisine(p)}` : ''}{dist(p.lat, p.lon)}
                  </span>
                </span>
                <Icon name="chevron" size={16} />
              </button>
            ))}
          </div>
          <p className="small muted" style={{ margin: 0 }}>{t('Locali da OpenStreetMap: l’elenco può essere incompleto. Orari da verificare.')}</p>
        </>
      )}
    </div>
  );
}

export default MappaSection;
