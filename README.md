# Murgio Eco-Helper — Martina Franca

Ricostruzione in TypeScript (React + Vite) di <https://murgio-eco-help-by-canmf.netlify.app/>, trasformata in PWA installabile con promemoria serali.

- **Oggi** — cosa esporre stasera per la tua via, prossimi ritiri, numeri utili
- **Calendario** — mese per mese per tutte le 10 zone (7 urbane settimanali, 3 agro quattordicinali con le date ufficiali 2026–2027), export `.ics` con avviso, stampa
- **Sosta** — EcoAlert, avvisi verificati sui divieti temporanei di sosta (vedi sotto)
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

### Sul Mac, sempre acceso

```bash
./scripts/installa-mac.sh          # prima installazione, e dopo ogni modifica per aggiornare
./scripts/installa-mac.sh log      # log in tempo reale
./scripts/installa-mac.sh stop     # ferma e rimuove il servizio (i dati restano)
```

Il servizio (launchd, `it.murgio.server`) parte al login e si riavvia da solo. Gira da una copia in `~/Services/murgio`
perché macOS non lascia leggere la Scrivania ai servizi in background; i dati (chiavi delle notifiche, iscritti, operatori)
stanno in `~/Services/murgio-data`, insieme a `server.env` con `VAPID_SUBJECT` e l'eventuale `ANTHROPIC_API_KEY`.
Per gestire gli operatori del servizio: `MURGIO_DATA_DIR=~/Services/murgio-data npm run ecoalert:user`.

Indirizzo pubblico https con Tailscale Funnel (gratis, indirizzo fisso `https://<mac>.<tailnet>.ts.net`):

```bash
tailscale funnel --bg 4350
```

### Sito pubblico su Netlify

L'app è su <https://murgio-martinafranca.netlify.app>: Netlify serve le pagine (si aprono anche a Mac spento) e inoltra
tutto ciò che inizia con `/api/` al server sul Mac tramite Tailscale Funnel, aggiungendo un'intestazione segreta
(`PROXY_SECRET` in `~/Services/murgio-data/server.env`) che permette al server di fidarsi dell'IP vero del visitatore.

```bash
./scripts/pubblica-netlify.sh          # build + pubblicazione (il netlify.toml col segreto si genera al volo, mai nel repo)
./scripts/pubblica-netlify.sh prova    # anteprima su un indirizzo provvisorio
```

### Mappa, mercato e "Parla con Murgio"

- **Città → Mappa** (Leaflet + tasselli OpenStreetMap): eventi del Comune (`/api/citta/eventi`, dall'open data del sito
  comunale, con coordinate), locali da OpenStreetMap (`/api/citta/luoghi`, Overpass, aggiornati ogni settimana; copia di
  riserva in `src/data/luoghi-snapshot.json`) e area del mercato.
- **Mercato del mercoledì** (`src/lib/mercato.ts`): avviso in Oggi il giorno prima e la mattina, scheda fissa in Sosta.
  Vie e orari sono **da verificare** (`VERIFIED = false`): niente ordinanza pubblicata online. Spostamenti in `CHANGES`.
- **Parla con Murgio** (`src/lib/murgio-chat.ts`): risposte offline senza AI, a parole chiave (IT/EN/DE) sui dati dell'app.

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

## EcoAlert – divieti temporanei di sosta

Scheda **Sosta** dell'app più pannello operatori su **`/admin`**. È l'implementazione del pacchetto tecnico EcoAlert, adattata allo stack esistente: server Node con archivio JSON al posto di Postgres/Supabase, Web Push VAPID già in uso, nessun account per i cittadini.

**Cittadini**
- Scelgono vie, contrade o quartieri dallo stradario GIAL (ricerca, suggerimento dalla via salvata, fino a 20 zone). Il GPS non serve.
- Scelgono le categorie e gli anticipi: 48 h, 24 h e 2 h (di default 24 h e 2 h).
- Vedono l'elenco degli avvisi ("Le mie zone" o "Tutta la città") e il dettaglio con tratto, orari, divieto, rimozione forzata, fonte e link all'atto. Gli avvisi restano consultabili anche offline.
- Possono cancellare tutto dal dispositivo e dal server.
- In "Oggi" compare un riquadro se c'è un divieto confermato nelle loro zone entro 3 giorni.

**Regole** (documenti 01 e 03 del pacchetto)
- Notifica "sposta l'auto" solo per avvisi `published` con divieto `confirmed`. Lavaggio o spazzamento senza ordinanza resta un'informazione di servizio.
- Abbinamento per ID di area, mai per raggio:
  - chi segue una via riceve gli avvisi della via e quelli del suo intero quartiere;
  - chi segue un quartiere riceve solo quelli indicati per tutto il quartiere.
- Un solo invio per ogni combinazione di evento, versione, iscritto e anticipo. Se l'avviso è pubblicato tardi, arriva una sola notifica "Nuovo divieto".
- Una modifica rilevante fa salire la versione e manda "Avviso aggiornato" a chi era già stato avvisato. Un annullamento manda "Avviso annullato".
- I testi usano sempre la data esplicita in Europe/Rome, mai "domani". Le notifiche non contengono dati personali.

**Operatori**
- Al primo avvio il server crea l'utente `admin` e scrive il token in `server/data/ECOALERT_PRIMO_ACCESSO.txt` (da cancellare dopo l'uso).
- Gli altri utenti si gestiscono così:
  ```bash
  npm run ecoalert:user -- add mario editor      # admin | editor | reviewer | viewer
  npm run ecoalert:user -- list | reset <nome> | remove <nome>
  ```
- Flusso: bozza → da verificare (redattore) → verificato, con checklist obbligatoria (revisore) → pubblicato (revisore). Gli stati alternativi sono "respinto" e "annullato"; gli avvisi passano a "scaduto" da soli quando finiscono.
- Ogni azione finisce nel registro delle operazioni.
- Import CSV con i modelli del pacchetto (`public/ecoalert/*.csv`):
  - gli eventi diventano sempre bozze e non vengono mai pubblicati da soli;
  - le aree (stradario ufficiale con alias) può importarle solo l'amministratore.
- I token sono salvati solo come hash. Dopo 5 tentativi sbagliati l'accesso si blocca per 10 minuti.

**Test di accettazione**

```bash
npm run test:ecoalert
```

Gli scenari del documento 05 girano su una cartella dati temporanea.

**Ancora da fare, servono dati o decisioni esterne**
- Stradario completo e ufficiale: allegati 12 e 14 del Comune, da importare in "Importa → Aree".
- Calendari di lavaggio con il divieto esplicito.
- Accordo di riutilizzo dei dati con Comune e GIAL. L'email modello è nel pacchetto.
- Monitoraggio automatico dell'Albo Pretorio con estrazione delle bozze.
- Geometrie GIS.
- Informativa privacy validata da un consulente.

Variabili utili:
- `MURGIO_DATA_DIR`: cartella dati alternativa;
- `ECOALERT_DRY_RUN=1`: scrive nel log invece di inviare le push;
- `VAPID_SUBJECT`: contatto per le push.

## Città – guida, ambiente, numeri

Tab **Città** (`/?tab=citta&sezione=guida|ambiente|numeri`).

- **Guida**: 18 luoghi del centro e dei dintorni (testi in IT/EN scritti per l'app, coordinate OpenStreetMap).
  **Cosa sto guardando?** riconosce l'edificio verso cui punti il telefono con GPS + bussola (`src/lib/pointing.ts`):
  niente internet, niente AI, nessun dato inviato. Senza bussola mostra il luogo più vicino.
  Opzionale: se il server parte con la variabile `ANTHROPIC_API_KEY`, compare anche
  **Riconosci da una foto** (Claude, `claude-opus-5-5`): la foto è ridotta a 1280 px senza EXIF, non viene salvata,
  limiti 12 foto/ora per IP e 300 al giorno. Senza credenziale la sezione semplicemente non compare.
- **Ambiente**: eventi e notizie del Comune con argomento “Gestione dell'ambiente”, letti dall'API open data OpenCity del sito comunale (cache 3 ore).
- **Numeri**: raccolta differenziata mese per mese dall'Osservatorio Regionale Rifiuti della Regione Puglia (ORP, codice ISTAT 073013), confronto con la media pugliese, tabella per anno (cache 12 ore; se l'ORP non risponde si usa `src/data/stats-snapshot.json`).

Le risposte esterne sono in cache in `server/data/citta-cache.json` (non va nel repository). `MURGIO_DATA_DIR` permette di spostare la cartella dati.

## Lingua

Interruttore **IT / EN / DE** in alto. La scelta resta salvata sul dispositivo; alla prima apertura vale la lingua del browser.
Le frasi italiane sono le chiavi (`t('…')` in `src/lib/i18n.ts`), le traduzioni sono in `src/lib/i18n-en.ts` e `src/lib/i18n-de.ts` (tedesco con il «Sie»; testi dei monumenti in `src/data/monuments-de.ts`): una frase senza traduzione resta in italiano.
Restano in italiano: il rifiutologo (nomi degli oggetti), le notizie del Comune, i testi delle notifiche push e il pannello operatori.

## Dati

`src/data/*.json` sono estratti dal sito originale (zone e vie, date agro, rifiutologo, quiz, livelli).
I giorni di ritiro delle 7 zone urbane e le date agro 2026 sono stati ricontrollati il 14/12/2026 sui calendari GIAL di marzo 2026 (un PDF per zona, link in `ZONE_PDF` in `src/data/index.ts`). Le date agro 2027 proseguono la cadenza di 14 giorni: GIAL non ha ancora pubblicato il calendario 2027. La logica dei ritiri è in `src/lib/schedule.ts`, condivisa tra app, service worker e server.
