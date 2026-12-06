#!/usr/bin/env bash
# Restarts elysium-store when it stops answering. A hung process never exits, so Restart= in the
# service can't help: on 2026-12-06 the store sat frozen for hours while systemd saw it as running.
# Run every minute by elysium-store-health.timer. Installed as /opt/elysium-store/bin/health.sh.
#
# Only "no answer within 20 s" counts as a failure. An error page (say, the database is down)
# is not something a restart fixes, so it is left alone. Three failures in a row restart the app.
set -u

STATE=/run/elysium-store-health.fails

# Leave a service that is stopped on purpose, or still starting, alone.
if ! systemctl is-active --quiet elysium-store; then
  rm -f "$STATE"
  exit 0
fi
started=$(systemctl show elysium-store -p ActiveEnterTimestampMonotonic --value)
now=$(cut -d' ' -f1 /proc/uptime | cut -d. -f1)
if (( now - started / 1000000 < 120 )); then
  exit 0
fi

code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 \
  -H 'Host: elysium-lifestyle.bd' -H 'X-Forwarded-Proto: https' \
  http://127.0.0.1:3700/robots.txt || true)
if [ "${code:-000}" != 000 ]; then
  rm -f "$STATE"
  exit 0
fi

fails=$(( $(cat "$STATE" 2>/dev/null || echo 0) + 1 ))
echo "$fails" >"$STATE"
echo "elysium-store did not answer within 20 s ($fails in a row)"
if (( fails >= 3 )); then
  rm -f "$STATE"
  echo "restarting elysium-store"
  systemctl restart elysium-store
fi
