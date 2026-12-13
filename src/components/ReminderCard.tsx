import { useState } from 'react';
import { usePrefs, setPrefs } from '../lib/prefs.ts';
import { detectSupport, enableReminder, permission, refreshReminder, sendTestNotification } from '../lib/notify.ts';
import { Icon } from './Icon.tsx';
import { Switch, toast } from './ui.tsx';
import { openInstall } from '../lib/install.ts';
import { t } from '../lib/i18n.ts';

export function ReminderCard({ detailed = false }: { detailed?: boolean }) {
  const prefs = usePrefs();
  const [busy, setBusy] = useState(false);
  const support = detectSupport();
  const perm = permission();
  const iosNeedsInstall = support.ios && !support.standalone;

  const toggle = async (on: boolean) => {
    if (!support.notifications) {
      toast(t('Questo browser non supporta le notifiche'), 'warn');
      return;
    }
    if (on && iosNeedsInstall) {
      if (!openInstall()) toast(t('Su iPhone aggiungi prima Murgio alla schermata Home'), 'warn');
      return;
    }
    setBusy(true);
    try {
      const res = await enableReminder(on);
      if (res === 'denied') toast(t('Notifiche bloccate: riattivale dalle impostazioni del browser'), 'warn');
      else if (on) toast(t('Promemoria attivo alle {h}', { h: prefs.reminder.time }) + (res === 'push' ? '' : ' ' + t('su questo dispositivo')), 'ok');
      else toast(t('Promemoria disattivato'));
    } catch {
      toast(t('Non sono riuscito ad attivare le notifiche'), 'warn');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="glass card">
      <div className="reminder-card">
        <span className="bell">
          <Icon name="bell" size={22} />
        </span>
        <div className="grow" style={{ flex: 1, minWidth: 0 }}>
          <h3>{t('Avvisami la sera prima')}</h3>
          <p style={{ marginTop: 2 }}>
            {prefs.reminder.enabled
              ? t('Ogni sera alle {h}, solo se domattina c’è ritiro.', { h: prefs.reminder.time })
              : t('Una notifica con i mastelli da esporre, solo quando serve.')}
          </p>
        </div>
        <Switch
          checked={prefs.reminder.enabled && perm === 'granted'}
          onChange={(v) => !busy && void toggle(v)}
          label={t('Promemoria serale')}
        />
      </div>

      {(detailed || prefs.reminder.enabled) && (
        <div className="list flush" style={{ marginTop: 12, borderTop: '0.5px solid var(--sep)' }}>
          <label className="row" style={{ paddingInline: 0 }}>
            <span className="grow title">{t('Orario')}</span>
            <input
              className="time-input"
              type="time"
              min="17:00"
              max="22:30"
              value={prefs.reminder.time}
              onChange={(e) => {
                if (!e.target.value) return;
                setPrefs((p) => ({ reminder: { ...p.reminder, time: e.target.value } }));
                void refreshReminder();
              }}
            />
          </label>
          <button
            className="row"
            style={{ paddingInline: 0, color: 'var(--blue)' }}
            disabled={perm !== 'granted'}
            onClick={() => void sendTestNotification().then(() => toast(t('Notifica di prova inviata'), 'ok'))}
          >
            <span className="grow">{t('Invia una notifica di prova')}</span>
          </button>
        </div>
      )}

      {iosNeedsInstall && (
        <div className="note blue" style={{ marginTop: 12 }}>
          <Icon name="share" />
          <span>
            {t('Su iPhone le notifiche arrivano solo dall’app installata sulla schermata Home.')}{' '}
            <button style={{ color: 'var(--blue)', fontWeight: 600 }} onClick={() => openInstall()}>
              {t('Mostrami come')}
            </button>
          </span>
        </div>
      )}
      {perm === 'denied' && (
        <div className="note red" style={{ marginTop: 12 }}>
          <Icon name="info" />
          <span>{t('Le notifiche sono bloccate per questo sito. Riattivale dalle impostazioni del browser.')}</span>
        </div>
      )}
    </div>
  );
}
