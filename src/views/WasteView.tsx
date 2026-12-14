import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { CONTACTS, FRACTION_META, LINKS, type Fraction } from '../data/index.ts';
import { byFraction, detectIntent, searchWaste } from '../lib/waste.ts';
import { Icon } from '../components/Icon.tsx';
import { Bin } from '../components/ui.tsx';
import type { Tab } from '../App.tsx';
import { getLang, t } from '../lib/i18n.ts';

const SUGGEST = ['Scontrino', 'Cartone della pizza', 'Bicchiere rotto', 'Pile', 'Olio di frittura', 'Pannolini', 'Tetrapak', 'Lampadina'];
const FILTERS: Fraction[] = ['Organico', 'Carta e Cartone', 'Plastica e Metalli', 'Vetro', 'Non Riciclabile', 'CCR / Raccolta Dedicata'];

export function WasteView({ go }: { go: (t: Tab) => void }) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Fraction | null>(null);
  const dq = useDeferredValue(q);
  const hits = useMemo(() => searchWaste(dq), [dq]);
  const intent = detectIntent(dq);
  const list = useMemo(() => (filter ? byFraction(filter) : []), [filter]);
  const best = hits[0];

  return (
    <div className="stack fade-in">
      <div>
        <h1 className="page-title">{t('Dove lo butto?')}</h1>
        <p className="page-sub">{t('Rifiutologo ufficiale ARO Taranto 2 · GIAL Ambiente')}</p>
        {getLang() !== 'it' && <p className="small muted" style={{ margin: '6px 0 0' }}>{t('Il rifiutologo ufficiale è in italiano: cerca il nome italiano dell’oggetto (es. “bottiglia”, “pile”, “cartone”).')}</p>}
      </div>

      <label className="search glass" style={{ height: 52, borderRadius: 16, background: 'var(--glass-strong)' }}>
        <Icon name="search" size={20} />
        <span className="sr-only">{t('Cerca un rifiuto')}</span>
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setFilter(null);
          }}
          placeholder={t('Es. cartone della pizza, pile, tappi…')}
          enterKeyHint="search"
          autoComplete="off"
        />
        {q && (
          <button onClick={() => setQ('')} aria-label={t('Cancella ricerca')}>
            <Icon name="close" size={18} />
          </button>
        )}
      </label>

      {!q && (
        <div className="chips" role="group" aria-label={t('Sfoglia per mastello')}>
          {FILTERS.map((f) => (
            <button key={f} className="chip" aria-pressed={filter === f} onClick={() => setFilter(filter === f ? null : f)}>
              <span aria-hidden="true">{FRACTION_META[f].glyph}</span> {t(FRACTION_META[f].short)}
            </button>
          ))}
        </div>
      )}

      {q && intent === 'riuso' && (
        <MurgioSays>
          {t('Se l’oggetto è integro e pulito portalo al Centro del Riuso del CCR Ortolini (lun–sab 15–17) o pubblicalo su riuso.arotaranto2.it: qualcuno lo prenderà gratis.')}
          <div className="btn-row">
            <button className="btn sm" onClick={() => go('riuso')}>{t('Come funziona')}</button>
            <a className="btn sm plain" href={LINKS.riuso} target="_blank" rel="noreferrer">{t('Bacheca online')}</a>
          </div>
        </MurgioSays>
      )}
      {q && intent === 'ingombranti' && (
        <MurgioSays>
          {t('Mobili ancora buoni? Centro del Riuso. Se sono rotti o sono materassi, prenota il ritiro gratuito a domicilio con GIAL.')}
          <div className="btn-row">
            <a className="btn sm" href={`tel:${CONTACTS.gialGreen}`}>{CONTACTS.gialGreenLabel} {t('da fisso')}</a>
            <a className="btn sm plain" href={`tel:${CONTACTS.gialMobile}`}>{CONTACTS.gialMobileLabel} {t('da cellulare')}</a>
          </div>
        </MurgioSays>
      )}

      {q && best && !intent && (
        <MurgioSays>
          <span style={{ display: 'block', marginBottom: 8 }}>
            {best.emoji ? `${best.emoji} ` : ''}
            <b>{best.name}</b>
          </span>
          <Bin f={best.fraction} />
          <span style={{ display: 'block', marginTop: 8 }}>{best.how}</span>
          <span className="small muted" style={{ display: 'block', marginTop: 6 }}>
            {t(FRACTION_META[best.fraction].bin)}
          </span>
        </MurgioSays>
      )}

      {q && !hits.length && (
        <div className="glass card empty">
          <img src="/img/murgio-sticker.png" alt="" />
          {t('Non conosco ancora “{q}”. Prova con un sinonimo, oppure chiedi a GIAL al', { q })}{' '}
          <a href={`tel:${CONTACTS.gialGreen}`}>{CONTACTS.gialGreenLabel}</a>.
        </div>
      )}

      {q && hits.length > 1 && (
        <>
          <div className="section-label">{t('Altri risultati')}</div>
          <ResultList items={hits.slice(1)} />
        </>
      )}

      {filter && (
        <>
          <div className="section-label">{t(filter)} · {t('{n} voci', { n: list.length })}</div>
          <ResultList items={list} hideBin />
        </>
      )}

      {!q && !filter && (
        <div className="glass card">
          <h3>{t('Domande frequenti')}</h3>
          <div className="btn-row">
            {SUGGEST.map((s) => (
              <button key={s} className="chip" onClick={() => setQ(s)}>{s}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function MurgioSays({ children }: { children: ReactNode }) {
  return (
    <div className="answer fade-in">
      <div className="murgio">
        <img src="/img/murgio-sticker.png" alt="Murgio" />
        <div className="bubble glass" style={{ flex: 1 }}>{children}</div>
      </div>
    </div>
  );
}

function ResultList({ items, hideBin }: { items: ReturnType<typeof searchWaste>; hideBin?: boolean }) {
  return (
    <div className="glass list flush">
      {items.map((h) => (
        <div key={h.source + h.name} className="row" style={{ alignItems: 'flex-start' }}>
          <span className="grow">
            <span className="title">{h.name}</span>
            <span className="detail">{h.how}</span>
          </span>
          {!hideBin && <Bin f={h.fraction} soft label="short" />}
        </div>
      ))}
    </div>
  );
}
