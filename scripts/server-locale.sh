#!/bin/zsh
# Avvia Murgio (app + API) in produzione su questo Mac. Lo lancia launchd: vedi scripts/installa-mac.sh.
# Gira dalla copia in ~/Services/murgio (macOS non lascia leggere la Scrivania ai servizi in background).
set -e
cd "$(dirname "$0")/.."
export MURGIO_DATA_DIR="${MURGIO_DATA_DIR:-$HOME/Services/murgio-data}"
if [[ -f "$MURGIO_DATA_DIR/server.env" ]]; then
  set -a; source "$MURGIO_DATA_DIR/server.env"; set +a
fi
export SERVE_DIST=1
export PORT="${PORT:-4350}"
exec node node_modules/tsx/dist/cli.mjs server/index.ts
