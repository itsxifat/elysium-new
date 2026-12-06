#!/usr/bin/env bash
# One-time setup of the Elysium storefront on the office server. Safe to re-run: it creates
# only what is missing and never touches other apps, their nginx sites or their databases.
# Usage (on the server, from the folder holding these files):  sudo bash setup.sh v24.21.0
#
# Creates: system user elysium-store; /opt/elysium-store (private Node, releases, bin);
# /var/lib/elysium-store/storage/uploads; /etc/elysium-store/elysium-store.env (root:elysium-store
# 640, database URL); PostgreSQL role + database elysium_store in the host cluster;
# elysium-store.service (enabled, started by the first release); elysium-store-health.timer, which
# restarts the store if it stops answering (bin/health.sh). nginx: see site.sh.
set -euo pipefail

NODE_VERSION=${1:?usage: setup.sh <node version, e.g. v24.21.0>}
APP=elysium-store
BASE=/opt/$APP
DATA=/var/lib/$APP
ETC=/etc/$APP
HERE=$(cd "$(dirname "$0")" && pwd)

id "$APP" >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --no-create-home --shell /usr/sbin/nologin "$APP"
install -d -o root -g root -m 755 "$BASE" "$BASE/releases" "$BASE/bin"
install -d -o "$APP" -g "$APP" -m 750 "$DATA" "$DATA/storage" "$DATA/storage/uploads"
install -d -o root -g "$APP" -m 750 "$ETC"

# Private Node runtime, verified against nodejs.org's checksums.
if [ "$("$BASE/node/bin/node" -v 2>/dev/null || true)" != "$NODE_VERSION" ]; then
  tmp=$(mktemp -d)
  f=node-$NODE_VERSION-linux-x64.tar.xz
  curl -fsSLo "$tmp/$f" "https://nodejs.org/dist/$NODE_VERSION/$f"
  curl -fsSLo "$tmp/SHASUMS256.txt" "https://nodejs.org/dist/$NODE_VERSION/SHASUMS256.txt"
  (cd "$tmp" && grep " $f\$" SHASUMS256.txt | sha256sum -c -)
  rm -rf "$BASE/node.new" && mkdir "$BASE/node.new"
  tar -xJf "$tmp/$f" -C "$BASE/node.new" --strip-components=1 --no-same-owner
  rm -rf "$BASE/node" && mv "$BASE/node.new" "$BASE/node"
  rm -rf "$tmp"
fi
echo "node $("$BASE/node/bin/node" -v)"

# Own role and database in the host PostgreSQL. The password goes straight into the env file.
if ! sudo -u postgres psql -Atc "select 1 from pg_roles where rolname = 'elysium_store'" | grep -q 1; then
  PW=$(openssl rand -hex 24)
  sudo -u postgres psql -v ON_ERROR_STOP=1 -q <<SQL
create role elysium_store login password '$PW' connection limit 30;
create database elysium_store owner elysium_store;
revoke connect on database elysium_store from public;
SQL
  (
    umask 027
    cat >"$ETC/$APP.env" <<ENV
DATABASE_URL=postgresql://elysium_store:$PW@127.0.0.1:5432/elysium_store?schema=public&connection_limit=10
DIRECT_URL=postgresql://elysium_store:$PW@127.0.0.1:5432/elysium_store?schema=public
NEXT_PUBLIC_SITE_URL=https://elysium-lifestyle.bd
ENV
  )
  unset PW
  echo "created database elysium_store"
fi
chown root:"$APP" "$ETC/$APP.env"
chmod 640 "$ETC/$APP.env"

for f in release.sh health.sh; do
  sed 's/\r$//' "$HERE/$f" >"$BASE/bin/$f"
  chmod 755 "$BASE/bin/$f"
done
for u in "$APP.service" "$APP-health.service" "$APP-health.timer"; do
  sed 's/\r$//' "$HERE/$u" >"/etc/systemd/system/$u"
  chmod 644 "/etc/systemd/system/$u"
done
systemctl daemon-reload
systemctl enable "$APP" >/dev/null
systemctl enable --now "$APP-health.timer" >/dev/null
echo "setup done; the first release starts the service"
