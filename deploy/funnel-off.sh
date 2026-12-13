#!/bin/sh
# Ends public access after the challenge (run by pongal-funnel-off.timer on 2027-01-15).
# The app stays up for the organiser inside the tailnet; friends' public link stops working.
# Fails closed: if Funnel is somehow still on afterwards, the app is stopped.
set -u
PORT=8050
HOST=$(tailscale status --json | python3 -I -c 'import sys,json;print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))')

funnel_on() {
  tailscale serve status --json 2>/dev/null | python3 -I -c '
import sys, json
d = json.load(sys.stdin)
print("yes" if (d.get("AllowFunnel") or {}).get(sys.argv[1] + ":443") else "no")' "$HOST"
}

systemctl --user disable --now pongal-funnel.timer >/dev/null 2>&1 || true
timeout 25 tailscale funnel --https=443 off >/dev/null 2>&1 || true
timeout 25 tailscale serve --bg --https=443 "http://127.0.0.1:$PORT" >/dev/null 2>&1 || true

if [ "$(funnel_on)" != "no" ]; then
  systemctl --user disable --now pongal-boys-fitness.service
  echo "Funnel still reported on for $HOST; stopped the app instead."
  exit 1
fi
echo "Funnel off. https://$HOST now works inside the tailnet only."
