# Murgio Eco-Helper — Martina Franca

Ricostruzione in TypeScript (React + Vite) di <https://murgio-eco-help-by-canmf.netlify.app/>, trasformata in PWA installabile con promemoria serali.

- **Oggi** — cosa esporre stasera per la tua via, prossimi ritiri, numeri utili
- **Calendario** — mese per mese per tutte le 10 zone (7 urbane settimanali, 3 agro quattordicinali con le date ufficiali 2026–2027), export `.ics` con avviso, stampa
- **Rifiuti** — rifiutologo ARO TA2 (oltre 800 voci) con ricerca tollerante
- **Riuso** — Centro del Riuso di Ortolini, verifica “Riuso o CCR?”, orari CCR/Infopoint
- **Gioca** — quiz “Che mastello?” e platform “Murgio tra i trulli” (9 livelli)
- **Contatti** — segnalazione WhatsApp al CAN con posizione GPS, Polizia Locale, GIAL, QR e locandina

## Avvio

```bash
npm install
npm run dev            # PWA su http://localhost:4350
npm run push:server    # (facoltativo) server Web Push su 4351, Vite fa da proxy per /api
```

Produzione, un solo processo che serve app + API push:

```bash
npm run build && npm start   # http://localhost:4350
```

## Notifiche

Il promemoria parte la sera prima di un ritiro, all’orario scelto (default 19:30), solo se domattina c’è qualcosa da esporre. Tre canali, usati in automatico:

1. **Web Push dal server** (`server/index.ts`) — affidabile anche ad app chiusa; è l’unico modo su iPhone (iOS 16.4+, app aggiunta alla schermata Home). Le chiavi VAPID vengono generate al primo avvio in `server/data/vapid.json`; imposta `VAPID_SUBJECT=mailto:tuo@indirizzo` in produzione.
2. **Periodic Background Sync** — Chrome/Edge con app installata, senza server.
3. **Timer in pagina** — quando l’app è aperta.

Tutti usano lo stesso `tag`, quindi non arrivano doppioni. Le notifiche richiedono HTTPS (o `localhost`): per provarle dal telefono serve servire l’app in HTTPS.

## Installazione (onboarding)

Usa [khmyznikov/pwa-install](https://github.com/khmyznikov/pwa-install) (MIT, in italiano), caricato in un chunk separato:

- **Chrome / Edge / Android**: finestra nativa con il pulsante “Installa” (il prompt viene catturato subito da `index.html`).
- **iPhone / iPad / Safari su Mac**: istruzioni passo-passo “Condividi → Aggiungi alla schermata Home” e galleria con gli screenshot del manifest.
- **Altri browser Android**: istruzioni di ripiego.

Quando compare: al primo avvio dopo la scelta della via; poi al massimo altre 2 volte, a distanza di almeno 3 giorni. Su iPhone si apre anche quando si prova ad attivare le notifiche senza aver installato l’app. In più c’è una card richiudibile in “Oggi” e un pulsante in “Contatti”. Logica in `src/lib/install.ts`.

Gli screenshot in `public/screenshots/` servono alla finestra di installazione di Chrome e alla galleria; sono esclusi dalla cache offline.

## Dati

`src/data/*.json` sono estratti dal sito originale (zone e vie, date agro, rifiutologo, quiz, livelli). La logica dei ritiri è in `src/lib/schedule.ts`, condivisa tra app, service worker e server.
