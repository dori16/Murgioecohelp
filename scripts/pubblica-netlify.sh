#!/bin/zsh
# Pubblica l'app su Netlify. Le pagine stanno su Netlify (si aprono anche a Mac spento),
# tutto ciò che inizia con /api/ viene inoltrato al server sul Mac tramite Tailscale Funnel.
#
#   ./scripts/pubblica-netlify.sh            build + pubblicazione in produzione
#   ./scripts/pubblica-netlify.sh prova      pubblica un'anteprima (indirizzo provvisorio)
#
# Prima volta: `netlify login`, poi `netlify link` (o `netlify sites:create`) in questa cartella.
# Il segreto per il proxy (PROXY_SECRET) sta in ~/Services/murgio-data/server.env e non va su GitHub.
set -e
SRC="$(cd "$(dirname "$0")/.." && pwd)"
DATA="$HOME/Services/murgio-data"
API_ORIGIN="${MURGIO_API_ORIGIN:-https://dorianos-mac-mini.tail8b1f4d.ts.net}"

# segreto condiviso Netlify → server: creato una volta, poi riusato (il server lo legge dallo stesso file)
touch "$DATA/server.env"; chmod 600 "$DATA/server.env"
if ! grep -q '^PROXY_SECRET=' "$DATA/server.env"; then
  echo "PROXY_SECRET=$(openssl rand -hex 24)" >> "$DATA/server.env"
  echo "Creato PROXY_SECRET: riavvio il server perché lo legga."
  launchctl kickstart -k "gui/$UID/it.murgio.server" 2>/dev/null || true
fi
SECRET="$(grep '^PROXY_SECRET=' "$DATA/server.env" | tail -1 | cut -d= -f2-)"

cd "$SRC"
npm run build

# cartella temporanea con dist + netlify.toml (il toml contiene il segreto: non resta nel progetto)
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT
cp -R dist "$OUT/dist"
[[ -d .netlify ]] && cp -R .netlify "$OUT/.netlify"
cat > "$OUT/netlify.toml" <<TOML
[[redirects]]
  from = "/api/*"
  to = "$API_ORIGIN/api/:splat"
  status = 200
  force = true
  headers = { X-Murgio-Proxy = "$SECRET" }

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200

[[headers]]
  for = "/*"
  [headers.values]
    Cache-Control = "no-cache"
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "strict-origin-when-cross-origin"

[[headers]]
  for = "/assets/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"
TOML

cd "$OUT"
if [[ "${1:-}" == "prova" ]]; then
  netlify deploy --dir dist
else
  netlify deploy --prod --dir dist
fi
