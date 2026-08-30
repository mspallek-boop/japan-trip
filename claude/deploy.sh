#!/usr/bin/env bash
# Deploy auf Netlify, ohne dass der Token je in einem Befehl oder Log auftaucht.
#
# Der Token steht in .env (von .gitignore ausgeschlossen), Zeile:
#   NETLIFY_AUTH_TOKEN=nfp_...
#
# Aufruf:  ./deploy.sh
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "Es fehlt .env mit der Zeile NETLIFY_AUTH_TOKEN=nfp_..." >&2
  exit 1
fi

set -a; . ./.env; set +a
: "${NETLIFY_AUTH_TOKEN:?NETLIFY_AUTH_TOKEN fehlt in .env}"

SITE_ID=7159a6c0-8987-4319-82f5-425c41ef4c90

npx tsc -b --noEmit
npx vitest run
npm run build
npx --yes netlify-cli deploy --prod \
  --dir=dist --functions=netlify/functions \
  --site="$SITE_ID" --no-build
