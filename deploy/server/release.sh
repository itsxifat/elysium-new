#!/usr/bin/env bash
# Installs a release built by deploy/deploy.sh, switches to it, and rolls back if the new
# release fails its health check. Installed as /opt/elysium-store/bin/release.sh.
# Usage: sudo /opt/elysium-store/bin/release.sh <tarball> <label>
set -euo pipefail

TARBALL=$1
LABEL=${2:-manual}
BASE=/opt/elysium-store
PORT=3700
ID=$(date -u +%Y%m%d-%H%M%S)-$LABEL
REL=$BASE/releases/$ID

mkdir -p "$REL"
tar -xzf "$TARBALL" -C "$REL"
test -f "$REL/server.js"
ln -sfn /var/lib/elysium-store/storage "$REL/storage" # uploads survive releases
chown -R root:root "$REL"
chmod -R go-w "$REL"
chown -R elysium-store:elysium-store "$REL/.next"   # the page cache is rewritten at runtime

PREV=$(readlink -f "$BASE/current" 2>/dev/null || true)
switch_to() { ln -sfn "$1" "$BASE/current.tmp" && mv -Tf "$BASE/current.tmp" "$BASE/current"; }

healthy() {
  local code=000
  for _ in $(seq 1 45); do
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 \
      -H 'Host: elysium-lifestyle.bd' -H 'X-Forwarded-Proto: https' "http://127.0.0.1:$PORT/" || true)
    [ "$code" = 200 ] && return 0
    sleep 1
  done
  echo "health check: last status $code" >&2
  return 1
}

switch_to "$REL"
systemctl restart elysium-store
if ! healthy; then
  journalctl -u elysium-store -n 40 --no-pager >&2 || true
  if [ -n "$PREV" ] && [ -d "$PREV" ] && [ "$PREV" != "$REL" ]; then
    switch_to "$PREV"
    systemctl restart elysium-store
    echo "rolled back to $(basename "$PREV")" >&2
  fi
  exit 1
fi

rm -f "$TARBALL"
# Keep the five newest releases.
ls -1dt "$BASE"/releases/*/ | tail -n +6 | xargs -r rm -rf
echo "release $ID is live"
