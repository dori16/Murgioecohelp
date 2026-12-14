#!/bin/zsh
# Murgio come servizio del Mac: parte al login e si riavvia da solo se si ferma.
#   ./scripts/installa-mac.sh            installa (la prima volta) o aggiorna e riavvia
#   ./scripts/installa-mac.sh stop       ferma e disinstalla il servizio (i dati restano)
#   ./scripts/installa-mac.sh log        mostra il log
# Codice in ~/Services/murgio, dati in ~/Services/murgio-data (iscritti, chiavi, operatori, server.env).
set -e
SRC="$(cd "$(dirname "$0")/.." && pwd)"
APP="$HOME/Services/murgio"
DATA="$HOME/Services/murgio-data"
LABEL=it.murgio.server
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/murgio-server.log"

case "${1:-installa}" in
  stop)
    launchctl bootout "gui/$UID/$LABEL" 2>/dev/null || true
    rm -f "$PLIST"
    echo "Servizio fermato e rimosso. I dati restano in $DATA."
    ;;
  log)
    tail -n 40 -f "$LOG"
    ;;
  installa)
    NODE_DIR="$(dirname "$(command -v node)")"
    mkdir -p "$APP" "$DATA" "$HOME/Library/LaunchAgents"
    # 1. dati: la prima volta copia quelli del progetto (chiavi delle notifiche, operatori EcoAlert)
    if [[ ! -f "$DATA/vapid.json" && -d "$SRC/server/data" ]]; then
      cp -Rp "$SRC/server/data/." "$DATA/"
      echo "Dati copiati in $DATA"
    fi
    if [[ ! -f "$DATA/server.env" ]]; then
      cat > "$DATA/server.env" <<'ENV'
# Configurazione del server Murgio su questo Mac. Non va su GitHub.
# Email di contatto per i servizi di notifica push (Apple e Google la richiedono):
VAPID_SUBJECT=mailto:inserisci-la-tua@email.it
# Facoltativa: abilita "Riconosci da una foto" con Claude
# ANTHROPIC_API_KEY=
ENV
      echo "Creato $DATA/server.env: inserisci la tua email in VAPID_SUBJECT."
    fi
    chmod 700 "$DATA"; chmod 600 "$DATA/server.env"
    # 2. codice: copia del progetto, senza dati e senza file locali
    rsync -a --delete --exclude node_modules --exclude dist --exclude dev-dist --exclude .git \
      --exclude server/data --exclude '.env*' "$SRC/" "$APP/"
    cd "$APP"
    if [[ ! -d node_modules || package-lock.json -nt node_modules/.package-lock.json ]]; then npm ci; fi
    npm run build
    # 3. servizio launchd
    cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array><string>/bin/zsh</string><string>$APP/scripts/server-locale.sh</string></array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>$NODE_DIR:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin</string>
    <key>MURGIO_DATA_DIR</key><string>$DATA</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
PL
    launchctl bootout "gui/$UID/$LABEL" 2>/dev/null || true
    # macOS impiega un attimo a scaricare il servizio vecchio: riprova qualche volta
    for i in 1 2 3 4 5; do
      launchctl bootstrap "gui/$UID" "$PLIST" 2>/dev/null && break
      sleep 1
    done
    launchctl print "gui/$UID/$LABEL" >/dev/null 2>&1 || { echo "Avvio del servizio non riuscito"; exit 1; }
    echo "Murgio attivo su http://localhost:4350 · log: $LOG"
    ;;
esac
