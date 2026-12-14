import { useMemo, useState } from 'react';
import { COLLECTED_FRACTIONS, DEFAULT_ZONE_ID, FRACTION_META, LINKS, ZONE_BY_ID, ZONE_PDF } from '../data/index.ts';
import { usePrefs } from '../lib/prefs.ts';
import {
  addDays, buildIcs, daysShort, formatDay, fractionName, fractionsOn, isAgro, monthName, sameDay, startOfDay, upcomingPickups
} from '../lib/schedule.ts';
import { Icon } from '../components/Icon.tsx';
import { Bin, binStyle, toast } from '../components/ui.tsx';
import { lower, t } from '../lib/i18n.ts';

const TIPS: { f: (typeof COLLECTED_FRACTIONS)[number]; text: string }[] = [
  { f: 'Plastica e Metalli', text: 'Svuota e sciacqua velocemente i contenitori; schiaccia bottiglie e lattine per ridurre il volume.' },
  { f: 'Carta e Cartone', text: 'Piega o lega gli scatoloni; niente carta unta o sporca di cibo, né scontrini termici.' },
  { f: 'Organico', text: 'Solo sacchetti compostabili. Nell’agro l’organico non si ritira: compostaggio domestico o CCR.' },
  { f: 'Vetro', text: 'Solo bottiglie e vasetti, senza tappi. Bicchieri, cristallo e ceramica vanno nel secco.' }
];

export function CalendarView({ pickStreet }: { pickStreet: () => void }) {
  const prefs = usePrefs();
  const zone = ZONE_BY_ID[prefs.zoneId] ?? ZONE_BY_ID[DEFAULT_ZONE_ID];
  const today = startOfDay(new Date());
  const [view, setView] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [selected, setSelected] = useState<Date>(addDays(today, 1));

  const cells = useMemo(() => {
    const first = new Date(view.y, view.m, 1);
    const offset = (first.getDay() + 6) % 7;
    const days = new Date(view.y, view.m + 1, 0).getDate();
    const out: (Date | null)[] = Array.from({ length: offset }, () => null);
    for (let d = 1; d <= days; d++) out.push(new Date(view.y, view.m, d));
    while (out.length % 7) out.push(null);
    return out;
  }, [view]);

  const shift = (delta: number) =>
    setView(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  const selFr = fractionsOn(zone, selected);
  const upcoming = useMemo(() => upcomingPickups(zone, today, 6), [zone]); // eslint-disable-line react-hooks/exhaustive-deps

  const downloadIcs = () => {
    const blob = new Blob([buildIcs(zone)], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `raccolta-${zone.id}-2026-2027.ics`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast(t('Calendario scaricato: aprilo per aggiungerlo'), 'ok');
  };

  return (
    <div className="stack fade-in">
      <div>
        <h1 className="page-title">{t('Calendario')}</h1>
        <p className="page-sub">
          {zone.name}
          {isAgro(zone) ? ' · ' + t('ritiro ogni 14 giorni') : ' · ' + t('ritiro settimanale')} ·{' '}
          <button className="no-print" style={{ color: 'var(--blue)' }} onClick={pickStreet}>
            {t('cambia zona')}
          </button>
        </p>
      </div>

      <div className="cols">
        <div className="glass card">
          <div className="cal-head">
            <h2>
              {monthName(view.m)} <span className="muted" style={{ fontWeight: 400 }}>{view.y}</span>
            </h2>
            <div className="nav no-print">
              {(view.y !== today.getFullYear() || view.m !== today.getMonth()) && (
                <button
                  className="btn sm tinted"
                  onClick={() => {
                    setView({ y: today.getFullYear(), m: today.getMonth() });
                    setSelected(today);
                  }}
                >
                  {t('Oggi')}
                </button>
              )}
              <button className="icon-btn" onClick={() => shift(-1)} aria-label={t('Mese precedente')}>
                <Icon name="back" size={22} />
              </button>
              <button className="icon-btn" onClick={() => shift(1)} aria-label={t('Mese successivo')}>
                <Icon name="chevron" size={22} />
              </button>
            </div>
          </div>
          <div className="cal-grid" role="grid">
            {daysShort().map((d) => (
              <div key={d} className="dow">{d}</div>
            ))}
            {cells.map((d, i) => {
              if (!d) return <div key={i} className="cal-day out" />;
              const fr = fractionsOn(zone, d);
              const cls = [
                'cal-day',
                sameDay(d, today) && 'today',
                sameDay(d, selected) && 'sel',
                d < today && 'past'
              ].filter(Boolean).join(' ');
              return (
                <button
                  key={i}
                  className={cls}
                  onClick={() => setSelected(d)}
                  aria-label={`${formatDay(d)}: ${fr.length ? fr.map(fractionName).join(', ') : t('nessun ritiro')}`}
                >
                  <span className="n">{d.getDate()}</span>
                  <span className="marks">
                    {fr.map((f) => (
                      <i key={f} style={binStyle(f)}>
                        <span>{t(FRACTION_META[f].short)}</span>
                      </i>
                    ))}
                  </span>
                </button>
              );
            })}
          </div>

          <div style={{ marginTop: 14, paddingTop: 14, borderTop: '0.5px solid var(--sep)' }}>
            <div className="muted small">{t('Ritiro di {d}', { d: lower(formatDay(selected)) })}</div>
            <div className="btn-row" style={{ marginTop: 8 }}>
              {selFr.length ? selFr.map((f) => <Bin key={f} f={f} />) : <span className="muted">{t('Nessun ritiro previsto')}</span>}
            </div>
            {selFr.length > 0 && (
              <p className="small muted" style={{ marginTop: 8 }}>
                {t('Esponi {d} dalle 20:00.', { d: lower(formatDay(addDays(selected, -1))) })}
              </p>
            )}
          </div>
        </div>

        <div className="stack">
          <div className="section-label">{t('In arrivo')}</div>
          <div className="glass list">
            {upcoming.map((p) => (
              <div key={p.date.toISOString()} className="row">
                <span className="date-badge">
                  <small>{monthName(p.date.getMonth()).slice(0, 3)}</small>
                  <b>{p.date.getDate()}</b>
                </span>
                <span className="grow">
                  <span className="title">{formatDay(p.date).split(' ')[0]}</span>
                  <span className="bins-inline">
                    {p.fractions.map((f) => (
                      <Bin key={f} f={f} soft label="short" />
                    ))}
                  </span>
                </span>
              </div>
            ))}
          </div>

          <div className="note">
            <Icon name="info" />
            <span>{t(zone.note)}</span>
          </div>

          <div className="btn-row no-print" style={{ marginTop: 0 }}>
            <button className="btn" onClick={downloadIcs}>
              <Icon name="download" size={18} /> {t('Aggiungi al calendario')}
            </button>
            <button className="btn plain" onClick={() => window.print()}>
              <Icon name="print" size={18} /> {t('Stampa')}
            </button>
          </div>
        </div>
      </div>

      <div className="section-label">{t('Come preparare i mastelli')}</div>
      <div className="cols cols-even">
        {TIPS.map((tip) => (
          <div key={tip.f} className="glass card">
            <Bin f={tip.f} soft />
            <p style={{ marginTop: 10 }}>{t(tip.text)}</p>
          </div>
        ))}
      </div>

      <div className="section-label">{t('Documenti ufficiali GIAL / ARO TA2')}</div>
      <div className="glass list no-print">
        {[
          { href: ZONE_PDF[zone.id] ?? LINKS.gialCalendarPdf, t: 'Calendario utenze domestiche', d: `${zone.name} · PDF GIAL` },
          { href: LINKS.gialAgroMapPdf, t: 'Mappa zone dell’agro', d: 'PDF · GIAL Ambiente' },
          { href: LINKS.gial, t: 'GIAL Ambiente — Martina Franca', d: 'gialambiente.it' },
          { href: LINKS.comune, t: 'Servizio di igiene urbana', d: 'Comune di Martina Franca' }
        ].map((l) => (
          <a key={l.href} className="row" href={l.href} target="_blank" rel="noreferrer">
            <span className="tile" style={{ background: 'var(--fill-2)', color: 'var(--label)' }}>
              <Icon name="map" size={16} />
            </span>
            <span className="grow">
              <span className="title">{t(l.t)}</span>
              <span className="detail">{t(l.d)}</span>
            </span>
            <span className="trail"><Icon name="external" size={16} /></span>
          </a>
        ))}
      </div>
    </div>
  );
}
