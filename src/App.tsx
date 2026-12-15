import { useCallback, useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Icon, type IconName } from './components/Icon.tsx';
import { Toaster, toast } from './components/ui.tsx';
import { StreetPicker } from './components/StreetPicker.tsx';
import { Today } from './views/Today.tsx';
import { CalendarView } from './views/CalendarView.tsx';
import { WasteView } from './views/WasteView.tsx';
import { ReuseView } from './views/ReuseView.tsx';
import { ContactsView } from './views/ContactsView.tsx';
import { GamesView } from './views/GamesView.tsx';
import { EcoAlertView } from './views/EcoAlertView.tsx';
import { CittaView } from './views/CittaView.tsx';
import { MurgioFab } from './components/MurgioChat.tsx';
import { LANGS, setLang, t as tr, useLang } from './lib/i18n.ts';
import { armLocalTimer } from './lib/notify.ts';
import { getPrefs } from './lib/prefs.ts';
import { maybeAutoPromptInstall } from './lib/install.ts';

export type Tab = 'oggi' | 'calendario' | 'rifiuti' | 'sosta' | 'citta' | 'riuso' | 'gioca' | 'contatti';

const TABS: { id: Tab; label: string; icon: IconName; mobile: boolean }[] = [
  { id: 'oggi', label: 'Oggi', icon: 'moon', mobile: true },
  { id: 'calendario', label: 'Calendario', icon: 'calendar', mobile: true },
  { id: 'rifiuti', label: 'Rifiuti', icon: 'search', mobile: true },
  { id: 'sosta', label: 'Sosta', icon: 'car', mobile: true },
  { id: 'citta', label: 'Città', icon: 'map', mobile: true },
  { id: 'riuso', label: 'Riuso', icon: 'reuse', mobile: false },
  { id: 'gioca', label: 'Gioca', icon: 'game', mobile: false },
  { id: 'contatti', label: 'Contatti', icon: 'phone', mobile: true }
];

const ALIASES: Record<string, Tab> = {
  calendar: 'calendario', ask: 'rifiuti', rifiutologo: 'rifiuti', game: 'gioca', giochi: 'gioca', contacts: 'contatti', ecoalert: 'sosta', parcheggio: 'sosta', guida: 'citta', city: 'citta', ambiente: 'citta', statistiche: 'citta', mappa: 'citta', eventi: 'citta', mercato: 'sosta'
};

function tabFromUrl(): Tab {
  const q = new URLSearchParams(location.search).get('tab') ?? location.hash.slice(1);
  const t = (ALIASES[q] ?? q) as Tab;
  return TABS.some((x) => x.id === t) ? t : 'oggi';
}

export function App() {
  const lang = useLang();
  const [tab, setTab] = useState<Tab>(tabFromUrl);
  const [picking, setPicking] = useState(false);
  const [nav, setNav] = useState(0);

  const go = useCallback((t: Tab, query?: string) => {
    setTab(t);
    setNav((n) => n + 1);
    history.replaceState(null, '', t === 'oggi' ? '/' : `/?tab=${t}${query ? '&' + query : ''}`);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  useEffect(() => {
    const onPop = () => setTab(tabFromUrl());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Il service worker apre /?tab=oggi al tocco della notifica
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMsg = () => setTab(tabFromUrl());
    navigator.serviceWorker.addEventListener('controllerchange', onMsg);
    return () => navigator.serviceWorker.removeEventListener('controllerchange', onMsg);
  }, []);

  const {
    needRefresh: [needRefresh],
    updateServiceWorker
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      armLocalTimer();
      // controlla aggiornamenti ogni ora
      if (reg) window.setInterval(() => void reg.update(), 60 * 60 * 1000);
    },
    onOfflineReady() {
      toast(tr('Pronta anche offline'), 'ok');
    }
  });

  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && armLocalTimer();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  // Onboarding: al primo avvio prima la via, poi la proposta di installazione;
  // alle visite successive la proposta torna con discrezione (max 3 volte, ogni 3+ giorni).
  const firstRun = useRef(false);
  useEffect(() => {
    if (!getPrefs().street && !localStorage.getItem('murgio.onboarded')) {
      localStorage.setItem('murgio.onboarded', '1');
      firstRun.current = true;
      const id = window.setTimeout(() => setPicking(true), 600);
      return () => window.clearTimeout(id);
    }
    const id = window.setTimeout(() => void maybeAutoPromptInstall(), 4000);
    return () => window.clearTimeout(id);
  }, []);

  const closePicker = useCallback(() => {
    setPicking(false);
    if (firstRun.current) {
      firstRun.current = false;
      window.setTimeout(() => void maybeAutoPromptInstall(), 900);
    }
  }, []);

  return (
    <>
      <div className="wallpaper" aria-hidden="true" />
      <Toaster />
      <div className="app">
        <header className="topbar">
          <img className="crest" src="/img/murgio-thumbs.jpg" alt={tr('Stemma Corpo Ambientale Nazionale Martina Franca')} />
          <div className="who">
            <b>Murgio Eco-Helper</b>
            <span>{tr('Corpo Ambientale Nazionale · Martina Franca')}</span>
          </div>
          <div className="spacer" />
          <div className="lang-switch no-print" role="group" aria-label="Lingua / Language / Sprache">
            {LANGS.map((l) => (
              <button key={l.id} aria-pressed={lang === l.id} title={l.label} onClick={() => setLang(l.id)}>{l.flag}</button>
            ))}
          </div>
          <nav className="nav-desktop glass" aria-label={tr("Sezioni")}>
            {TABS.map((t) => (
              <button key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}>
                <Icon name={t.icon} size={16} />
                {tr(t.label)}
              </button>
            ))}
          </nav>
        </header>

        {needRefresh && (
          <div className="glass card no-print" style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 16 }}>
            <Icon name="refresh" />
            <span style={{ flex: 1 }}>{tr('È disponibile una nuova versione.')}</span>
            <button className="btn sm" onClick={() => void updateServiceWorker(true)}>{tr('Aggiorna')}</button>
          </div>
        )}

        <main key={`${lang}-${nav}`}>
          {tab === 'oggi' && <Today go={go} pickStreet={() => setPicking(true)} />}
          {tab === 'calendario' && <CalendarView pickStreet={() => setPicking(true)} />}
          {tab === 'rifiuti' && <WasteView go={go} />}
          {tab === 'sosta' && <EcoAlertView openId={new URLSearchParams(location.search).get('avviso')} onMarketMap={() => go('citta', 'sezione=mappa&livello=mercato')} />}
          {tab === 'citta' && <CittaView initial={new URLSearchParams(location.search).get('sezione') ?? new URLSearchParams(location.search).get('tab')} />}
          {tab === 'riuso' && <ReuseView />}
          {tab === 'gioca' && <GamesView />}
          {tab === 'contatti' && <ContactsView />}
        </main>

        <footer className="small muted no-print" style={{ textAlign: 'center', marginTop: 36, lineHeight: 1.6 }}>
          {tr('Dati: calendari GIAL Ambiente / ARO TA2. In caso di festività il servizio può variare: fa fede il calendario ufficiale.')}
        </footer>
      </div>

      <nav className="tabbar glass" aria-label={tr("Sezioni")}>
        {TABS.filter((t) => t.mobile).map((t) => (
          <button key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}>
            <Icon name={t.icon} size={23} />
            {tr(t.label)}
          </button>
        ))}
      </nav>

      <MurgioFab go={go} />
      {picking && <StreetPicker onClose={closePicker} />}
    </>
  );
}
