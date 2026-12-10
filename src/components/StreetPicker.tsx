import { useMemo, useState } from 'react';
import { ZONES, ZONE_BY_ID } from '../data/index.ts';
import { searchStreets, zoneFromCoords } from '../lib/streets.ts';
import { getPrefs, setPrefs } from '../lib/prefs.ts';
import { refreshReminder } from '../lib/notify.ts';
import { Icon } from './Icon.tsx';
import { Sheet, toast } from './ui.tsx';

export function StreetPicker({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const [area, setArea] = useState<'urbano' | 'agro'>(ZONE_BY_ID[getPrefs().zoneId]?.type ?? 'urbano');
  const hits = useMemo(() => searchStreets(q), [q]);
  const current = getPrefs();

  const choose = (street: string | null, zoneId: string) => {
    setPrefs({ street, zoneId });
    void refreshReminder();
    toast(`${street ?? ZONE_BY_ID[zoneId].name} salvata come tua zona`, 'ok');
    onClose();
  };

  const gps = () => {
    if (!navigator.geolocation) return toast('Il GPS non è disponibile su questo dispositivo', 'warn');
    toast('Cerco la tua posizione…');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const id = zoneFromCoords(p.coords.latitude, p.coords.longitude);
        choose('Posizione attuale (stimata)', id);
      },
      () => toast('Non riesco a leggere la posizione', 'warn'),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <Sheet title="La tua via" onClose={onClose}>
      <label className="search">
        <Icon name="search" size={18} />
        <span className="sr-only">Cerca via o contrada</span>
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Via, corso, contrada…"
          enterKeyHint="search"
          autoComplete="off"
        />
        {q && (
          <button onClick={() => setQ('')} aria-label="Cancella">
            <Icon name="close" size={16} />
          </button>
        )}
      </label>

      {q ? (
        hits.length ? (
          <div className="glass list flush">
            {hits.map((h) => (
              <button key={h.zone.id + h.street} className="row" onClick={() => choose(h.street, h.zone.id)}>
                <span className="grow">
                  <span className="title">{h.street}</span>
                  <span className="detail">{h.zone.name}</span>
                </span>
                {current.street === h.street && <Icon name="check" style={{ color: 'var(--blue)' }} />}
              </button>
            ))}
          </div>
        ) : (
          <div className="note blue">
            <Icon name="info" />
            <span>
              Non trovo “{q}”. Scegli la zona qui sotto: trovi le mappe ufficiali nella pagina Calendario.
            </span>
          </div>
        )
      ) : (
        <button className="btn tinted block" onClick={gps}>
          <Icon name="locate" size={18} /> Usa la mia posizione
        </button>
      )}

      <div className="segmented" role="group" aria-label="Tipo di zona">
        <button aria-pressed={area === 'urbano'} onClick={() => setArea('urbano')}>Centro abitato</button>
        <button aria-pressed={area === 'agro'} onClick={() => setArea('agro')}>Agro</button>
      </div>
      <div className="glass list">
        {ZONES.filter((z) => z.type === area).map((z) => (
          <button key={z.id} className="row" onClick={() => choose(null, z.id)}>
            <span className="tile" style={{ background: z.type === 'agro' ? '#5a7d2a' : 'var(--navy)' }}>
              <Icon name="map" size={16} />
            </span>
            <span className="grow">
              <span className="title">{z.name}</span>
              <span className="detail" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {z.streets.slice(0, 4).join(', ')}…
              </span>
            </span>
            {current.zoneId === z.id && !current.street && <Icon name="check" style={{ color: 'var(--blue)' }} />}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
