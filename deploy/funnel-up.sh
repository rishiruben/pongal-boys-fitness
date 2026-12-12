#!/bin/sh
# Public HTTPS for the app via Tailscale Funnel.
# Runs every 2 minutes from pongal-funnel.timer until Funnel is allowed on the tailnet
# (one click by the tailnet admin), then points the app at the public URL and stops itself.
set -u
APP="$HOME/workspace/pongal-boys-fitness"
PORT=8050
HOST=$(tailscale status --json | python3 -I -c 'import sys,json;print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))')
URL="https://$HOST"

funnel_on() {
  tailscale serve status --json 2>/dev/null | python3 -I -c '
import sys, json
d = json.load(sys.stdin) if sys.stdin.readable() else {}
print("yes" if (d.get("AllowFunnel") or {}).get(sys.argv[1] + ":443") else "no")' "$HOST"
}

if [ "$(funnel_on)" != "yes" ]; then
  timeout 25 tailscale funnel --bg --https=443 "http://127.0.0.1:$PORT" >/dev/null 2>&1 || true
fi
if [ "$(funnel_on)" != "yes" ]; then
  echo "Funnel not enabled yet for $HOST (tailnet admin must allow it)."
  exit 0
fi

# Funnel is on: make the app use the public address (sign-in links, Strava callback, webhooks).
if ! grep -q "^PUBLIC_BASE_URL=\"$URL\"" "$APP/.env" 2>/dev/null; then
  sed -i '/^PUBLIC_BASE_URL=/d' "$APP/.env"
  echo "PUBLIC_BASE_URL=\"$URL\"" >> "$APP/.env"
  systemctl --user restart pongal-boys-fitness.service
  echo "Funnel on; app now public at $URL"
fi
systemctl --user disable --now pongal-funnel.timer >/dev/null 2>&1 || true
