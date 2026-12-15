import { Icon } from './Icon.tsx';
import { Tile } from './ui.tsx';
import { area, VERIFIED, marketSoon, nextMarket } from '../lib/mercato.ts';
import { formatDay } from '../lib/schedule.ts';
import { lower, t } from '../lib/i18n.ts';

/**
 * Mercato del mercoledì. `compact`: solo il giorno prima e la mattina stessa (pagina Oggi);
 * altrimenti scheda fissa con prossima data e vie (pagina Sosta).
 */
export function MercatoCard({ compact, onMap }: { compact?: boolean; onMap: () => void }) {
  const soon = marketSoon();
  if (compact && !soon) return null;
  const { date, moved } = nextMarket();
  const when = soon === 'oggi' ? t('Oggi') : soon === 'domani' ? t('Domani') : formatDay(date);

  if (compact)
    return (
      <button className="glass card today-alert" onClick={onMap}>
        <Tile icon="car" color="var(--orange)" size={20} />
        <span className="grow">
          <span className="small" style={{ color: 'var(--orange)', fontWeight: 600 }}>
            {soon === 'oggi' ? t('Oggi c’è il mercato') : t('Domani c’è il mercato')}
          </span>
          <h3 style={{ margin: '2px 0' }}>{t('Non lasciare l’auto nell’area del mercato')}</h3>
          <span className="small muted" style={{ display: 'block' }}>{area().slice(0, 2).join(' · ')}</span>
        </span>
        <Icon name="chevron" size={16} style={{ color: 'var(--label-3)', marginTop: 4 }} />
      </button>
    );

  return (
    <div className="glass card">
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <Tile icon="car" color="var(--orange)" size={20} />
        <div className="grow">
          <div className="small" style={{ color: 'var(--orange)', fontWeight: 600 }}>{t('Mercato settimanale')}</div>
          <h2 style={{ margin: '2px 0 4px' }}>
            {soon ? when : t('Prossimo: {d}', { d: lower(when) })}
            {moved && <span className="small muted"> · {t('data spostata')}</span>}
          </h2>
          <p style={{ margin: 0 }}>
            {t('Ogni mercoledì mattina. Nell’area del mercato non si può parcheggiare:')}{' '}
            <b>{area().join(', ')}</b>.
          </p>
          {!VERIFIED && (
            <p className="small muted" style={{ margin: '8px 0 0' }}>
              {t('Vie e orari sono da verificare: fanno fede i cartelli sul posto e le ordinanze della Polizia Locale.')}
            </p>
          )}
          <button className="btn sm" style={{ marginTop: 10 }} onClick={onMap}>
            <Icon name="map" size={16} />
            {t('Vedi sulla mappa')}
          </button>
        </div>
      </div>
    </div>
  );
}
