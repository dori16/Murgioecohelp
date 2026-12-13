import { hideInstallCard, useInstall } from '../lib/install.ts';
import { Icon } from './Icon.tsx';
import { t } from '../lib/i18n.ts';

export function InstallCard() {
  const install = useInstall();
  if (!install.canInstall || install.cardHidden) return null;
  return (
    <div className="glass card install-card fade-in">
      <img src="/pwa-192.png" alt="" />
      <div style={{ flex: 1, minWidth: 0 }}>
        <h3>{t('Murgio sulla schermata Home')}</h3>
        <p>
          {install.apple
            ? t('Un tocco per aprirla e le notifiche della sera prima anche su iPhone.')
            : t('Si apre come un’app, funziona offline e ti avvisa prima del ritiro.')}
        </p>
        <div className="btn-row" style={{ marginTop: 10 }}>
          <button className="btn sm" onClick={() => install.open()}>
            {install.apple ? t('Mostrami come') : t('Installa')}
          </button>
        </div>
      </div>
      <button className="icon-btn dismiss" onClick={hideInstallCard} aria-label={t('Non ora')}>
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}
