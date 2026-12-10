import { useState } from 'react';
import { CONTACTS, LINKS } from '../data/index.ts';
import { Icon } from '../components/Icon.tsx';

const YES = [
  ['🪑', 'Mobili e piccoli arredi integri'],
  ['🔌', 'Elettrodomestici funzionanti'],
  ['🚲', 'Biciclette e attrezzatura sportiva'],
  ['🧸', 'Giocattoli e articoli per l’infanzia'],
  ['📚', 'Libri, fumetti e giochi da tavolo'],
  ['🍽️', 'Stoviglie, soprammobili, oggettistica']
];
const NO = [
  ['💔', 'Oggetti rotti, scheggiati o guasti'],
  ['🛏️', 'Materassi, reti usurate e sanitari'],
  ['🧪', 'Vernici, solventi, rifiuti pericolosi'],
  ['🗑️', 'Sacchi di rifiuti indifferenziati']
];

type Cat = 'mobile' | 'elettro' | 'bici' | 'libri' | 'materasso';

export function ReuseView() {
  const [cat, setCat] = useState<Cat>('mobile');
  const [ok, setOk] = useState(true);
  const [tari, setTari] = useState(true);

  const verdict = !tari ? 'tari' : cat === 'materasso' || !ok ? 'ccr' : 'riuso';

  return (
    <div className="stack fade-in">
      <div>
        <h1 className="page-title">Centro del Riuso</h1>
        <p className="page-sub">C.C.R. Ortolini · Strada Padre Bonaventura · aperto dal 1° dicembre 2026</p>
      </div>

      <div className="cols">
        <div className="stack">
          <div className="glass card">
            <h2>Dai una seconda vita alle cose</h2>
            <p>
              Mobili, elettrodomestici, bici, giochi e libri ancora in buono stato non sono rifiuti. Portali al Centro del
              Riuso oppure scegli e ritira gratis quello che ti serve. Il servizio è riservato alle utenze TARI di
              Martina Franca: porta la tessera sanitaria dell’intestatario o l’ultimo avviso TARI.
            </p>
            <div className="btn-row">
              <a className="btn" href={LINKS.riuso} target="_blank" rel="noreferrer">
                Bacheca online <Icon name="external" size={16} />
              </a>
              <a className="btn plain" href={LINKS.ccrMaps} target="_blank" rel="noreferrer">
                <Icon name="map" size={18} /> Indicazioni
              </a>
            </div>
          </div>

          <div className="cols cols-even">
            <div className="glass card">
              <h3>Sì, si possono portare</h3>
              <ul className="yesno">
                {YES.map(([e, t]) => (
                  <li key={t}><span className="e">{e}</span>{t}</li>
                ))}
              </ul>
            </div>
            <div className="glass card">
              <h3>No, vanno al CCR</h3>
              <ul className="yesno">
                {NO.map(([e, t]) => (
                  <li key={t}><span className="e">{e}</span>{t}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="glass card">
            <h3>Come funziona</h3>
            <div className="list flush" style={{ marginTop: 6 }}>
              <div className="row" style={{ paddingInline: 0, alignItems: 'flex-start' }}>
                <span className="tile" style={{ background: 'var(--green)' }}>1</span>
                <span className="grow">
                  <span className="title">In sede, lun–sab 15:00–17:00</span>
                  <span className="detail">
                    Gli operatori controllano che l’oggetto sia pulito, integro e funzionante e lo mettono in esposizione.
                    Chiunque sia iscritto alla TARI può ritirarlo gratis.
                  </span>
                </span>
              </div>
              <div className="row" style={{ paddingInline: 0, alignItems: 'flex-start' }}>
                <span className="tile" style={{ background: 'var(--blue)' }}>2</span>
                <span className="grow">
                  <span className="title">Da casa, su riuso.arotaranto2.it</span>
                  <span className="detail">
                    Pubblica foto e descrizione di ciò che vuoi regalare, o guarda cosa c’è già al centro prima di andarci.
                  </span>
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="stack">
          <div className="glass card">
            <h3>Va al Riuso o al CCR?</h3>
            <p>Tre domande e Murgio ti dice dove portarlo.</p>
            <div className="stack" style={{ gap: 12, marginTop: 14 }}>
              <label className="field">
                Che cos’è
                <select className="select" value={cat} onChange={(e) => setCat(e.target.value as Cat)}>
                  <option value="mobile">Mobile, sedia, tavolo, libreria</option>
                  <option value="elettro">Elettrodomestico piccolo o grande</option>
                  <option value="bici">Bicicletta, passeggino, giocattoli</option>
                  <option value="libri">Libri, stoviglie, oggettistica</option>
                  <option value="materasso">Materasso, divano usurato, sanitario</option>
                </select>
              </label>
              <div className="field">
                In che stato è
                <div className="segmented">
                  <button aria-pressed={ok} onClick={() => setOk(true)}>Integro e funzionante</button>
                  <button aria-pressed={!ok} onClick={() => setOk(false)}>Rotto o rovinato</button>
                </div>
              </div>
              <div className="field">
                Hai un’utenza TARI a Martina Franca?
                <div className="segmented">
                  <button aria-pressed={tari} onClick={() => setTari(true)}>Sì</button>
                  <button aria-pressed={!tari} onClick={() => setTari(false)}>No</button>
                </div>
              </div>
              {verdict === 'riuso' && (
                <div className="note green">
                  <Icon name="check" />
                  <span>
                    <b>Va bene per il Centro del Riuso.</b> Portalo a Ortolini lun–sab 15:00–17:00 con la tessera
                    sanitaria, oppure pubblicalo sulla bacheca online.
                  </span>
                </div>
              )}
              {verdict === 'ccr' && (
                <div className="note red">
                  <Icon name="truck" />
                  <span>
                    <b>Non è riutilizzabile.</b> Portalo gratis al CCR Ortolini negli orari ordinari, o prenota il ritiro
                    ingombranti a domicilio al <a href={`tel:${CONTACTS.gialGreen}`}>{CONTACTS.gialGreenLabel}</a>.
                  </span>
                </div>
              )}
              {verdict === 'tari' && (
                <div className="note">
                  <Icon name="info" />
                  <span>
                    <b>Serve un’utenza TARI attiva</b> nel Comune di Martina Franca, con tessera sanitaria
                    dell’intestatario o avviso TARI.
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="glass card">
            <h3>Orari</h3>
            <dl className="hours" style={{ marginTop: 10 }}>
              <dt>Centro del Riuso</dt>
              <dd>Lun–Sab 15:00–17:00</dd>
              <dt>CCR · ott–mag</dt>
              <dd>Lun–Ven 13–19 · Sab 10–19 · Dom 9–12</dd>
              <dt>CCR · giu–set</dt>
              <dd>Lun–Sab 7:30–19:30 · Dom 9–12</dd>
              <dt>Infopoint</dt>
              <dd>Lun Mer Ven Sab 8:30–12:30 · Mar Gio 15:30–17:30</dd>
            </dl>
            <p className="small">Chiuso nei festivi.</p>
          </div>

          <div className="glass card">
            <h3>Centri di raccolta e Infopoint</h3>
            <p>
              Ai <b>CCR Ortolini</b> (Strada Padre Bonaventura) e <b>Zona Industriale</b> (Via G. Marraffa 21) le utenze
              TARI portano gratis ingombranti, RAEE, olio esausto, pile, vernici e sfalci (e l’organico, per chi abita
              nell’agro). All’<b>Infopoint di Via Rossini 22</b> si ritirano mastelli e carrellati e si attiva il ritiro
              pannolini e pannoloni.
            </p>
            <div className="btn-row">
              <a className="btn sm plain" href={LINKS.ccrMaps} target="_blank" rel="noreferrer">CCR Ortolini</a>
              <a className="btn sm plain" href={LINKS.ccrIndustrialeMaps} target="_blank" rel="noreferrer">CCR Zona Industriale</a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
