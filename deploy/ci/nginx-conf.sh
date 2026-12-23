#!/usr/bin/env bash
# Puts a conf for this site into the shared proxy and reloads it, or leaves the confs as they were.
#
# Every site's conf lives in the one proxy's conf.d, so a conf that fails `nginx -t` and stays there breaks the next
# reload for every site, whichever deploy makes it. When the test fails, the conf before is put back and nginx is not
# reloaded. The same when the running nginx does not take the new conf up, which it says to nobody but its own log.
#
# Usage: nginx-conf.sh [--check] <conf file>
#   --check: only tests the conf among the other sites', and puts the one before back. Asked before anything stops: a conf
#            the proxy refuses would otherwise be found when there is no way forward.
# Env:   PROXY_CONF, PROXY_CONTAINER, PROXY_LOCK (docs/runbooks/release.md)
#
#   . nginx-conf.sh   gives a script `is_switched`: whether the proxy sends people to this version, or still to 0.x.
set -euo pipefail

# shellcheck source=deploy/ci/settings.sh
. "$(dirname "${BASH_SOURCE[0]}")/settings.sh"

# pdf-editor.conf begins with its own name, and the conf of 0.x with something else.
is_switched() { [ "$(sudo head -n 1 "$PROXY_CONF" 2>/dev/null)" = '# pdf-editor-core' ]; }

# <the proxy>: the process ids of the workers that take requests, without those that only finish what they have begun.
workers() {
  # shellcheck disable=SC2016 # for the shell in the proxy
  docker exec "$1" sh -c 'for p in /proc/[0-9]*; do
    [ "$(tr -d "\000" <"$p/cmdline" 2>/dev/null)" != "nginx: worker process" ] || echo "${p#/proc/}"
  done' | sort
}

# <the proxy> <its workers before the reload>: whether it uses the conf it was told to load. `nginx -s reload` only sends
# a signal and is always content, and some faults pass `nginx -t` and are found by the running nginx alone, such as a zone
# whose key another site has changed. It then goes on with the conf it had. It starts new workers for a conf it has taken
# up, and for no other.
taken_up() {
  local now
  for _ in $(seq 1 20); do
    sleep 1
    now=$(workers "$1") || continue
    [ -z "$now" ] || [ -n "$(comm -12 <(echo "$2") <(echo "$now"))" ] || return 0
  done
  return 1
}

install_conf() {
  local check="" src proxy serving
  if [ "${1:-}" = --check ]; then
    check=yes
    shift
  fi
  src=$1
  need PROXY_CONF PROXY_CONTAINER PROXY_LOCK
  proxy=$(docker ps -q -f "name=$PROXY_CONTAINER")
  [ -n "$proxy" ] || { echo "The proxy (PROXY_CONTAINER) does not run on this host." >&2; exit 1; }

  # One conf change at a time across every project deploying here: PROXY_LOCK is the file all of them lock.
  exec 9>"$PROXY_LOCK"
  flock 9

  before=$(mktemp)
  had_old="" reloaded=""
  if sudo test -f "$PROXY_CONF"; then
    sudo cp "$PROXY_CONF" "$before"
    had_old=yes
  fi
  # Whatever ends this script before the proxy uses the new conf, a cancelled job included.
  put_back() {
    if [ -n "$had_old" ]; then sudo cp "$before" "$PROXY_CONF"; else sudo rm -f "$PROXY_CONF"; fi
    rm -f "$before"
    # Should it have been slow rather than unwilling, it is not left with a conf that is no longer there.
    [ -z "$reloaded" ] || docker exec "$proxy" nginx -s reload || true
  }
  trap put_back EXIT
  sudo cp "$src" "$PROXY_CONF"

  if ! docker exec "$proxy" nginx -t; then
    echo "nginx -t failed with the new conf: the confs are as they were, and nginx was not reloaded." >&2
    exit 1
  fi
  [ -z "$check" ] || exit 0

  serving=$(workers "$proxy")
  [ -n "$serving" ] || { echo "The proxy's workers cannot be seen, so nobody could say whether it uses the new conf: the confs are as they were." >&2; exit 1; }
  # A job that is cancelled now is finished first: it takes seconds, and the conf in the folder and the one in use would
  # otherwise be two.
  trap '' INT TERM
  reloaded=yes
  docker exec "$proxy" nginx -s reload
  if ! taken_up "$proxy" "$serving"; then
    echo "The proxy did not take the new conf up, though nginx -t passed: its own log says why. The confs are as they were." >&2
    exit 1
  fi
  trap - EXIT INT TERM
  rm -f "$before"
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then install_conf "$@"; fi
