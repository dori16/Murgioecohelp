import { useMemo } from 'react';
import { CONTACTS, ZONE_BY_ID, DEFAULT_ZONE_ID, RIFIUTOLOGO, WASTE_GUIDE, whatsappLink } from '../data/index.ts';
import { usePrefs } from '../lib/prefs.ts';
import {
  dayName, daysShort, formatDay, fractionsOn, joinFractions, monthName, relativeDayLabel, startOfDay, tonight, upcomingPickups
} from '../lib/schedule.ts';
import { Icon } from '../components/Icon.tsx';
import { Bin, Tile } from '../components/ui.tsx';
import { ReminderCard } from '../components/ReminderCard.tsx';
import { UpcomingBanCard } from './EcoAlertView.tsx';
import { InstallCard } from '../components/InstallCard.tsx';
import { MercatoCard } from '../components/MercatoCard.tsx';
import type { Tab } from '../App.tsx';
import { locale, lower, nounCase, t } from '../lib/i18n.ts';
import { latest, useStats } from '../lib/citta.ts';

function relativeLong(d: Date, now: Date): string {
  const r = relativeDayLabel(d, now);
  return r === dayName(d.getDay()) ? formatDay(d) : `${r}, ${lower(formatDay(d))}`;
}

export function Today({ go, pickStreet }: { go: (t: Tab, query?: string) => void; pickStreet: () => void }) {
  const prefs = usePrefs();
  const zone = ZONE_BY_ID[prefs.zoneId] ?? ZONE_BY_ID[DEFAULT_ZONE_ID];
  const now = new Date();
  const hour = now.getHours();
  const night = hour < 6; // dopo mezzanotte conta il ritiro di stamattina
  const dayKey = now.toDateString() + night;
  const t0 = useMemo(
    () => (night ? { date: startOfDay(now), fractions: fractionsOn(zone, now) } : tonight(zone, now)),
    [zone, dayKey] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const next = useMemo(() => upcomingPickups(zone, now, 5, night), [zone, dayKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const afterTonight = t0.fractions.length ? next.slice(1) : next;
  const when = night ? t('entro le 06:00') : hour >= 20 ? t('stasera, adesso') : t('stasera dalle 20:00');

  return (
    <div className="stack fade-in">
      <section className="hero" aria-label={t('Cosa esporre stasera')}>
        <img src="/img/murgio-scenic.jpg" alt="" />
        <div className="hero-inner">
          <button className="where" onClick={pickStreet}>
            <Icon name="pin" size={15} />
            <span className="zone">{zone.name}</span>
            {prefs.street && <span className="street">{prefs.street}</span>}
            <Icon name="chevron" size={14} />
          </button>
          <div>
            <div className="eyebrow">
              {lower(formatDay(now)).replace(/^./, (c) => c.toUpperCase())} · {when}
            </div>
            <h1 className="headline">
              {t0.fractions.length ? t('Esponi {f}', { f: nounCase(joinFractions(t0.fractions)) }) : night ? t('Stamattina niente ritiro') : t('Stasera niente mastelli')}
            </h1>
          </div>
          {t0.fractions.length > 0 ? (
            <div className="bins">
              {t0.fractions.map((f) => (
                <Bin key={f} f={f} size="lg" />
              ))}
            </div>
          ) : (
            next[0] && (
              <div className="bins">
                <span className="foot">{t('Prossimo ritiro {d}:', { d: lower(formatDay(next[0].date)) })}</span>
                {next[0].fractions.map((f) => (
                  <Bin key={f} f={f} />
                ))}
              </div>
            )
          )}
          <div className="foot">
            <Icon name="clock" size={15} />
            {zone.id === 'u_centro'
              ? t('Fuori 20:00–06:00 · centro storico 05:00–08:00 del giorno stesso')
              : t('Fuori dalle 20:00, entro le 06:00 · niente sacco nero')}
          </div>
        </div>
      </section>

      <div className="cols">
        <div className="stack">
          <UpcomingBanCard onOpen={() => go('sosta')} />
          <MercatoCard compact onMap={() => go('citta', 'sezione=mappa&livello=mercato')} />
          <InstallCard />
          <ReminderCard />

          <div className="section-label">{t('Prossimi ritiri')}</div>
          <div className="glass list">
            {afterTonight.slice(0, 4).map((p) => (
              <button key={p.date.toISOString()} className="row" onClick={() => go('calendario')}>
                <span className="date-badge">
                  <small>{daysShort()[(p.date.getDay() + 6) % 7]}</small>
                  <b>{p.date.getDate()}</b>
                </span>
                <span className="grow">
                  <span className="title">{relativeLong(p.date, now)}</span>
                  <span className="bins-inline">
                    {p.fractions.map((f) => (
                      <Bin key={f} f={f} soft label="short" />
                    ))}
                  </span>
                </span>
                <span className="trail">
                  <Icon name="chevron" size={16} />
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="stack">
          <div className="section-label">{t('Numeri utili')}</div>
          <div className="quick">
            <a className="glass" href={whatsappLink('Salve Corpo Ambientale Nazionale Martina Franca, vorrei segnalare un problema ambientale: ')} target="_blank" rel="noreferrer">
              <span className="tile" style={{ background: 'var(--wa)' }}><Icon name="whatsapp" size={22} /></span>
              {t('Segnala abbandono')}
              <small>{CONTACTS.canPhoneLabel}</small>
            </a>
            <a className="glass" href={`tel:${CONTACTS.gialGreen}`}>
              <Tile icon="truck" color="var(--orange)" size={22} />
              {t('Ingombranti')}
              <small>{CONTACTS.gialGreenLabel}</small>
            </a>
            <a className="glass" href={`tel:${CONTACTS.policeHq}`}>
              <Tile icon="shield" color="var(--blue)" size={22} />
              {t('Polizia Locale')}
              <small>{CONTACTS.policeHqLabel}</small>
            </a>
          </div>

          <button className="glass card promo" onClick={() => go('rifiuti')}>
            <img src="/img/murgio-sticker.png" alt="" />
            <span>
              <span className="kicker">{t('Rifiutologo')}</span>
              <h3>{t('Dove lo butto?')}</h3>
              <p>{t('Oltre {n} oggetti, con le regole ufficiali ARO TA/2.', { n: Math.floor((RIFIUTOLOGO.length + WASTE_GUIDE.length) / 50) * 50 })}</p>
            </span>
          </button>

          <button className="glass card promo" onClick={() => go('riuso')} style={{ alignItems: 'flex-start' }}>
            <span className="tile" style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--green)' }}>
              <Icon name="reuse" size={24} />
            </span>
            <span>
              <span className="kicker">{t('Nuovo dal 1° dicembre')}</span>
              <h3>{t('Centro del Riuso a Ortolini')}</h3>
              <p>{t('Mobili, bici, giochi e libri ancora buoni: portali o prendili gratis, lun–sab 15–17.')}</p>
            </span>
          </button>

          <StatsPromo onOpen={() => go('citta', 'sezione=numeri')} />

          <button className="glass card promo" onClick={() => go('gioca')} style={{ alignItems: 'flex-start' }}>
            <span className="tile" style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--navy)' }}>
              <Icon name="game" size={24} />
            </span>
            <span>
              <span className="kicker" style={{ color: 'var(--blue)' }}>{t('Per i più piccoli')}</span>
              <h3>{t('Gioca con Murgio')}</h3>
              <p>{t('Un quiz a tempo e un’avventura tra i trulli per imparare la differenziata.')}</p>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

/** Riquadro con l'ultima percentuale di differenziata: porta a Città → Numeri. */
function StatsPromo({ onOpen }: { onOpen: () => void }) {
  const { data } = useStats();
  const { year, row } = latest(data);
  const month = lower(monthName(row.m - 1));
  return (
    <button className="glass card promo" onClick={onOpen} style={{ alignItems: 'flex-start' }}>
      <span className="tile" style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--green)', fontWeight: 700, fontSize: 13 }}>
        {Math.round(row.rd)}%
      </span>
      <span>
        <span className="kicker">{t('I numeri di Martina')}</span>
        <h3>{t('{p}% di differenziata a {m} {y}', { p: row.rd.toLocaleString(locale(), { maximumFractionDigits: 1 }), m: month, y: year })}</h3>
        <p>{t('Mese per mese, confronto con la Puglia e dati ufficiali della Regione.')}</p>
      </span>
    </button>
  );
}
