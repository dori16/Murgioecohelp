/**
 * Onboarding per installare la PWA, basato su <pwa-install> di khmyznikov
 * (https://github.com/khmyznikov/pwa-install, MIT): prompt nativo su Chromium,
 * istruzioni guidate su iPhone/iPad/Safari, fallback per gli altri browser Android.
 * Lo usiamo in modalità manuale: decidiamo noi quando mostrarlo.
 */
import { useEffect, useState } from 'react';
import { t } from './i18n.ts';

interface PwaInstallElement extends HTMLElement {
  showDialog(forced?: boolean): void;
  hideDialog(): void;
  isInstallAvailable: boolean;
  isUnderStandaloneMode: boolean;
  isAppleMobilePlatform: boolean;
  isAppleDesktopPlatform: boolean;
  isAndroidFallback: boolean;
  isInAppBrowser: boolean;
  externalPromptEvent: Event | null;
  styles: Record<string, string>;
}

const ASKED_KEY = 'murgio.install.asked'; // { n, at }
const CARD_KEY = 'murgio.install.cardHidden';
const DONE_KEY = 'murgio.install.done';

let el: PwaInstallElement | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((s) => s());

function mount(): PwaInstallElement {
  if (el) return el;
  el = document.createElement('pwa-install') as PwaInstallElement;
  el.setAttribute('manifest-url', '/manifest.webmanifest');
  el.setAttribute('manual-apple', '');
  el.setAttribute('manual-chrome', '');
  el.setAttribute(
    'install-description',
    t('Aggiungi Murgio alla schermata Home: si apre come un’app, funziona anche senza connessione e ti avvisa la sera prima del ritiro.')
  );
  el.styles = { '--tint-color': '#007aff' };
  const early = (window as Window & { __bip?: Event }).__bip;
  if (early) el.externalPromptEvent = early;
  for (const ev of ['pwa-install-available-event', 'pwa-user-choice-result-event', 'pwa-install-success-event']) {
    el.addEventListener(ev, emit);
  }
  el.addEventListener('pwa-install-success-event', () => localStorage.setItem(DONE_KEY, '1'));
  document.body.appendChild(el);
  // il componente (Lit + galleria) arriva in un chunk separato; quando è pronto ricalcoliamo
  ready = import('@khmyznikov/pwa-install')
    .then(() => customElements.whenDefined('pwa-install'))
    .then(() => new Promise<void>((r) => window.setTimeout(r, 300)))
    .then(emit);
  return el;
}

let ready: Promise<void> = Promise.resolve();
export const installReady = (): Promise<void> => ready;

window.addEventListener('beforeinstallprompt', (e) => {
  if (el && !el.externalPromptEvent) el.externalPromptEvent = e;
  emit();
});
window.addEventListener('appinstalled', () => {
  localStorage.setItem(DONE_KEY, '1');
  emit();
});

export function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    (el?.isUnderStandaloneMode ?? false)
  );
}

/** Possiamo offrire l'installazione su questo dispositivo/browser? */
export function canOfferInstall(): boolean {
  if (isStandalone() || localStorage.getItem(DONE_KEY)) return false;
  const e = mount();
  if (e.isInAppBrowser) return false;
  return e.isInstallAvailable || e.isAppleMobilePlatform || e.isAppleDesktopPlatform || e.isAndroidFallback;
}

/** Apre la finestra di installazione. Ritorna false se non è possibile qui. */
export function openInstall(): boolean {
  if (!canOfferInstall()) return false;
  const e = mount();
  const apple = e.isAppleMobilePlatform || e.isAppleDesktopPlatform;
  e.showDialog(apple || e.isAndroidFallback);
  const prev = readAsked();
  localStorage.setItem(ASKED_KEY, JSON.stringify({ n: prev.n + 1, at: Date.now() }));
  return true;
}

function readAsked(): { n: number; at: number } {
  try {
    return { n: 0, at: 0, ...JSON.parse(localStorage.getItem(ASKED_KEY) ?? '{}') };
  } catch {
    return { n: 0, at: 0 };
  }
}

/**
 * Proposta automatica, con discrezione: al massimo 3 volte,
 * a distanza di almeno 3 giorni l'una dall'altra.
 */
export async function maybeAutoPromptInstall(): Promise<void> {
  await ready;
  const { n, at } = readAsked();
  if (n >= 3 || Date.now() - at < 3 * 86_400_000) return;
  if (document.querySelector('.sheet')) return; // non sovrapporsi ad altri fogli
  openInstall();
}

export function hideInstallCard(): void {
  localStorage.setItem(CARD_KEY, '1');
  emit();
}

export function useInstall() {
  const [, force] = useState(0);
  useEffect(() => {
    mount();
    const s = () => force((x) => x + 1);
    subs.add(s);
    // la disponibilità si calcola in modo asincrono (manifest, beforeinstallprompt)
    const t = window.setTimeout(s, 1500);
    return () => {
      subs.delete(s);
      window.clearTimeout(t);
    };
  }, []);
  const apple = !!el && (el.isAppleMobilePlatform || el.isAppleDesktopPlatform);
  return {
    canInstall: canOfferInstall(),
    standalone: isStandalone(),
    apple,
    cardHidden: localStorage.getItem(CARD_KEY) === '1',
    open: openInstall
  };
}

mount();
