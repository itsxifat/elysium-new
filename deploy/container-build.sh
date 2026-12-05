#!/usr/bin/env bash
# Runs inside the node:24 Linux container started by deploy/deploy.sh; don't run it directly.
# Builds the standalone server and packs it into /out/elysium-store.tar.gz.
# Needs DATABASE_URL: the shop pages are prerendered from the live database at build time.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive NEXT_TELEMETRY_DISABLED=1

apt-get update -qq >/dev/null
apt-get install -y -qq --no-install-recommends openssl ca-certificates >/dev/null

# Copy the sources, leaving out anything local to this PC.
mkdir -p /build
tar -C /src \
  --exclude=./.git --exclude=./node_modules --exclude=./.next --exclude=./storage --exclude=./deploy \
  --exclude=./tools --exclude=./.impeccable --exclude=./tsconfig.tsbuildinfo \
  --exclude=./.env --exclude='./.env.*' \
  -cf - . | tar -xf - -C /build
cd /build

npm ci --no-audit --no-fund
NEXT_OUTPUT=standalone npx next build

S=.next/standalone
cp -r public "$S/public"
cp -r .next/static "$S/.next/static"
rm -f "$S/.env" "$S/.env.production"

# The server needs these Linux binaries; fail the build if tracing missed one.
test -f "$S/server.js"
ls "$S"/node_modules/.prisma/client/libquery_engine-debian-openssl-3.0.x.so.node >/dev/null
ls -d "$S"/node_modules/@img/sharp-linux-x64 >/dev/null

tar -czf /out/elysium-store.tar.gz -C "$S" .
echo "packed $(du -h /out/elysium-store.tar.gz | cut -f1)"
