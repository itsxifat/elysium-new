#!/usr/bin/env bash
# Puts elysium-lifestyle.bd on nginx and gets its Let's Encrypt certificate. Run once, after the
# first release is live:  sudo bash site.sh
# Leaves every other site alone and keeps nginx valid: if `nginx -t` fails, the site is removed.
set -euo pipefail

DOMAIN=elysium-lifestyle.bd
HERE=$(cd "$(dirname "$0")" && pwd)
AVAIL=/etc/nginx/sites-available/$DOMAIN
ENABLED=/etc/nginx/sites-enabled/$DOMAIN

if [ -e "$AVAIL" ]; then
  echo "$AVAIL already exists (certbot edits it), so it was left as it is."
else
  sed 's/\r$//' "$HERE/nginx-site.conf" >"$AVAIL"
  chmod 644 "$AVAIL"
fi
[ -L "$ENABLED" ] || ln -s "$AVAIL" "$ENABLED"

if ! nginx -t; then
  rm -f "$ENABLED"
  echo "nginx -t failed; $DOMAIN was disabled again and nginx was not reloaded." >&2
  exit 1
fi
systemctl reload nginx

if [ ! -d "/etc/letsencrypt/live/$DOMAIN" ]; then
  certbot --nginx -d "$DOMAIN" --redirect --non-interactive --keep-until-expiring
fi
nginx -t && systemctl reload nginx
echo "https://$DOMAIN is on nginx"
