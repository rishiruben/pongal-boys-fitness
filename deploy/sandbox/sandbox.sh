#!/bin/bash
# Run the app inside a bubblewrap sandbox so a bug in it cannot reach anything else on this host.
#
#   Filesystem: an empty home directory with only Node (read-only), this app (read-only),
#               data/ and .next/cache (writable). ~/.hermes, ~/.ssh, credentials: not there.
#   Processes:  own PID namespace; other processes (and their environments) are invisible.
#   Network:    own empty network namespace. In through app.sock only; out only through the
#               host bridge's allow-listed CONNECT proxy (www.strava.com:443). No LAN, no tailnet,
#               no host loopback services.
#
# Usage (from systemd):  APP_NAME=prod LISTEN=127.0.0.1:8050 deploy/sandbox/sandbox.sh
#        verification:   APP_NAME=prod LISTEN=127.0.0.1:18050 deploy/sandbox/sandbox.sh check
# App settings come from .env; DATABASE_URL, DISABLE_JOBS and PUBLIC_BASE_URL may be overridden via env.
set -euo pipefail

APP=$(cd "$(dirname "$0")/../.." && pwd)
NAME=${APP_NAME:?set APP_NAME}
LISTEN=${LISTEN:?set LISTEN, e.g. 127.0.0.1:8050}
MODE=${1:-serve}
NODE_DIR="$HOME/.hermes/node"
RUN="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}/pongal-$NAME"
BRIDGE="$APP/deploy/sandbox/bridge.py"

install -d -m 700 "$RUN"
rm -f "$RUN"/*.sock
mkdir -p "$APP/data" "$APP/.next/cache"

env_args=(
  --clearenv
  --setenv HOME "$HOME"
  --setenv PATH "$NODE_DIR/bin:/usr/bin:/bin"
  --setenv NODE_ENV production
  --setenv NEXT_TELEMETRY_DISABLED 1
  --setenv NODE_USE_ENV_PROXY 1
  --setenv HTTPS_PROXY http://127.0.0.1:3128
  --setenv HTTP_PROXY http://127.0.0.1:3128
  --setenv NO_PROXY 127.0.0.1,localhost
  --setenv NODE_NO_WARNINGS 1
)
for v in DATABASE_URL DISABLE_JOBS PUBLIC_BASE_URL; do
  if [ -n "${!v:-}" ]; then env_args+=(--setenv "$v" "${!v}"); fi
done

bwrap_args=(
  --unshare-all --die-with-parent --new-session --cap-drop ALL
  --ro-bind /usr /usr --symlink usr/bin /bin --symlink usr/sbin /sbin
  --symlink usr/lib /lib --symlink usr/lib64 /lib64
  --ro-bind /etc /etc
  --proc /proc --dev /dev --tmpfs /tmp
  --tmpfs "$HOME"
  --ro-bind "$NODE_DIR" "$NODE_DIR"
  --ro-bind "$APP" "$APP"
  --bind "$APP/data" "$APP/data"
  --bind "$APP/.next/cache" "$APP/.next/cache"
  --bind "$RUN" /run/bridge
  --chdir "$APP"
  "${env_args[@]}"
)

inner_bridge="python3 -I deploy/sandbox/bridge.py inner --app-sock /run/bridge/app.sock --egress-sock /run/bridge/egress.sock --app-port 3000 --proxy-port 3128"
if [ "$MODE" = check ]; then
  inner="$inner_bridge & sleep 1; node deploy/sandbox/probe.mjs"
else
  inner="$inner_bridge & node node_modules/next/dist/bin/next start -p 3000 -H 127.0.0.1 & wait -n; exit 1"
fi

python3 -I "$BRIDGE" host --listen "$LISTEN" --app-sock "$RUN/app.sock" --egress-sock "$RUN/egress.sock" --allow www.strava.com:443 &
host_pid=$!
bwrap "${bwrap_args[@]}" /bin/bash -c "$inner" &
sandbox_pid=$!
trap 'kill $host_pid $sandbox_pid 2>/dev/null' TERM INT

if [ "$MODE" = check ]; then
  wait $sandbox_pid; rc=$?
  kill $host_pid 2>/dev/null; wait 2>/dev/null
  exit $rc
fi
set +e
wait -n $host_pid $sandbox_pid
rc=$?
kill $host_pid $sandbox_pid 2>/dev/null
wait
exit $(( rc == 0 ? 1 : rc ))
