#!/bin/sh
set -eu
umask 077
: "${RADIUS_BRIDGE_SECRET:?Set the same bridge secret as Customer Service}"
: "${RADIUS_SHARED_SECRET:?Set the NAS shared secret}"
[ "${#RADIUS_BRIDGE_SECRET}" -ge 32 ] && [ "${#RADIUS_SHARED_SECRET}" -ge 32 ] || {
  echo 'Use independent secrets with at least 32 characters.' >&2
  exit 1
}
export RADIUS_BRIDGE_SECRET RADIUS_SHARED_SECRET
export WANCOM_RADIUS_API="${WANCOM_RADIUS_API:-http://127.0.0.1:3000}"
export WANCOM_RADIUS_BIND_IP="${WANCOM_RADIUS_BIND_IP:-127.0.0.1}"
export WANCOM_RADIUS_CLIENT_IP="${WANCOM_RADIUS_CLIENT_IP:-127.0.0.1}"
export WANCOM_RADIUS_AUTH_PORT="${WANCOM_RADIUS_AUTH_PORT:-1812}"
export WANCOM_RADIUS_ACCT_PORT="${WANCOM_RADIUS_ACCT_PORT:-1813}"

wancom_config_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
wancom_radius_config=${FREERADIUS_CONFIG_DIR:-$(brew --prefix)/etc/raddb}
wancom_runtime=$(mktemp -d "${TMPDIR:-/tmp}/wancom-raddb.XXXXXX")
wancom_radius_pid=
cleanup() {
  if [ -n "$wancom_radius_pid" ]; then kill "$wancom_radius_pid" 2>/dev/null || true; fi
  rm -rf "$wancom_runtime"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

mkdir "$wancom_runtime/sites-enabled" "$wancom_runtime/mods-enabled" "$wancom_runtime/log" "$wancom_runtime/run"
cp -L "$wancom_radius_config/dictionary" "$wancom_radius_config/proxy.conf" "$wancom_runtime/"
cp -RL "$wancom_radius_config/policy.d" "$wancom_runtime/policy.d"
cp "$wancom_config_dir/wancom-site" "$wancom_runtime/sites-enabled/wancom"
cp "$wancom_config_dir/wancom" "$wancom_runtime/mods-enabled/wancom"
cp -L "$wancom_radius_config/mods-available/always" "$wancom_runtime/mods-enabled/always"
cp "$wancom_config_dir/clients.conf" "$wancom_runtime/clients.conf"
export WANCOM_RADIUS_RUNTIME=$wancom_runtime
sed -E 's|^[[:space:]]*logdir[[:space:]]*=.*|logdir = $ENV{WANCOM_RADIUS_RUNTIME}/log|; s|^[[:space:]]*run_dir[[:space:]]*=.*|run_dir = $ENV{WANCOM_RADIUS_RUNTIME}/run|' "$wancom_radius_config/radiusd.conf" > "$wancom_runtime/radiusd.conf"

radiusd -f -l stdout -d "$wancom_runtime" "$@" &
wancom_radius_pid=$!
wait "$wancom_radius_pid"
