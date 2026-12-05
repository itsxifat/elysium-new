#!/usr/bin/env bash
# Builds the store on this PC and releases it to the office server (elysium-lifestyle.bd).
# Run from the project root in Git Bash, with Docker Desktop running:
#
#   bash deploy/deploy.sh
#
# Steps: open an SSH tunnel to the server's database, apply prisma/schema.prisma (stops on any
# change that would lose data), build in a Linux container against the live data, upload, and
# switch with a health check and automatic rollback (server side: /opt/elysium-store/bin/release.sh).
#
# First deploy only: SEED=1 ADMIN_EMAIL=... ADMIN_PASSWORD=... bash deploy/deploy.sh
# seeds the catalogue (SEED_MODE=catalogue). The seed never touches an existing catalogue.
#
# The server login is kept out of the repo: put DEPLOY_HOST (user@host) and DEPLOY_KEY (path to
# the SSH private key) in deploy/.deploy.env, which git ignores, or set them in the environment.
set -euo pipefail

cd "$(dirname "$0")/.."
# shellcheck disable=SC1091
[ -f deploy/.deploy.env ] && . deploy/.deploy.env
HOST=${DEPLOY_HOST:?set DEPLOY_HOST in deploy/.deploy.env}
KEY=${DEPLOY_KEY:?set DEPLOY_KEY in deploy/.deploy.env}
SITE_URL=https://elysium-lifestyle.bd
NODE_IMAGE=node:24.21.0-bookworm-slim # keep in step with the server's /opt/elysium-store/node
TUNNEL_PORT=${TUNNEL_PORT:-15432}
SSH=(ssh -i "$KEY" -o IdentitiesOnly=yes -o BatchMode=yes)

OUT=deploy/.out
mkdir -p "$OUT"
LABEL=${LABEL:-$(date +%Y%m%d%H%M)}

docker info >/dev/null 2>&1 || { echo "Start Docker Desktop first." >&2; exit 1; }

# The database URL lives only on the server; read it for this run without saving it here.
DB_URL=$("${SSH[@]}" "$HOST" "sudo -n sed -n 's/^DIRECT_URL=//p' /etc/elysium-store/elysium-store.env")
[ -n "$DB_URL" ] || { echo "Could not read DIRECT_URL from the server." >&2; exit 1; }
LOCAL_URL=${DB_URL/127.0.0.1:5432/127.0.0.1:$TUNNEL_PORT}
DOCKER_URL=${DB_URL/127.0.0.1:5432/host.docker.internal:$TUNNEL_PORT}

echo "→ opening a tunnel to the server's database on localhost:$TUNNEL_PORT"
"${SSH[@]}" -N -o ExitOnForwardFailure=yes -L "$TUNNEL_PORT:127.0.0.1:5432" "$HOST" &
TUNNEL=$!
trap 'kill $TUNNEL 2>/dev/null || true' EXIT
for _ in $(seq 1 20); do
  (echo >"/dev/tcp/127.0.0.1/$TUNNEL_PORT") 2>/dev/null && break
  sleep 0.5
done

echo "→ applying the schema"
DATABASE_URL=$LOCAL_URL DIRECT_URL=$LOCAL_URL npx prisma db push --skip-generate

if [ "${SEED:-}" = 1 ]; then
  echo "→ seeding the catalogue"
  : "${ADMIN_EMAIL:?set ADMIN_EMAIL}" "${ADMIN_PASSWORD:?set ADMIN_PASSWORD}"
  SEED_MODE=catalogue DATABASE_URL=$LOCAL_URL DIRECT_URL=$LOCAL_URL npx tsx prisma/seed.ts
fi

echo "→ building in $NODE_IMAGE"
rm -f "$OUT/elysium-store.tar.gz"
MSYS_NO_PATHCONV=1 docker run --rm \
  -v "$(cygpath -w "$PWD"):/src:ro" \
  -v "$(cygpath -w "$PWD/$OUT"):/out" \
  -v elysium-store-npm:/root/.npm \
  -v elysium-store-prisma:/root/.cache/prisma \
  -e DATABASE_URL="$DOCKER_URL&connection_limit=2" \
  -e DIRECT_URL="$DOCKER_URL" \
  -e NEXT_PUBLIC_SITE_URL="$SITE_URL" \
  "$NODE_IMAGE" bash /src/deploy/container-build.sh

kill $TUNNEL 2>/dev/null || true

echo "→ uploading"
"${SSH[@]}" "$HOST" "mkdir -p ~/elysium-store-upload"
scp -i "$KEY" -o IdentitiesOnly=yes -o BatchMode=yes -q "$OUT/elysium-store.tar.gz" "$HOST:elysium-store-upload/$LABEL.tar.gz"

echo "→ releasing"
"${SSH[@]}" "$HOST" "sudo -n /opt/elysium-store/bin/release.sh \$HOME/elysium-store-upload/$LABEL.tar.gz $LABEL"
echo "✓ $SITE_URL"
