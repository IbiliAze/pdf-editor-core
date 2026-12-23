#!/usr/bin/env bash
# The one step of 1.0.0 that no other release has: 0.x's API stops, its accounts are copied from MySQL, and the proxy is
# switched to the new version (docs/adrs/0010-accounts-are-copied-from-mysql-once-with-their-sessions.md,
# docs/runbooks/first-deploy.md). It is a manual job, run by a person on the server once deploy:production has passed.
#
# Everything that can be asked beforehand is, while 0.x still serves everybody: the new version runs, the proxy takes its
# conf, the old static files can be reached, the mail server takes the new version's password, and the copy itself is
# rehearsed on the real accounts. After that, whatever fails or is cancelled starts 0.x's API again and leaves the proxy
# alone. The switch itself is finished once it has begun. MySQL is only ever read.
#
# Usage: move-accounts.sh          move the accounts and switch
#        move-accounts.sh --back   send people to 0.x again: its API is started, then the proxy gets the conf it had.
#                                  Until 1.1.0, which takes 0.x away.
# Env:   IMAGE and the settings of the host (docs/runbooks/release.md)
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=deploy/ci/nginx-conf.sh
. "$here/nginx-conf.sh"
need IMAGE STACK_NAME STACK_DIR PROXY_CONF PROXY_CONTAINER PROXY_LOCK OLD_STATIC_UPSTREAM OLD_API_SERVICE

service="${STACK_NAME}_pdf-editor-core"
old_conf="$STACK_DIR/proxy-conf-of-0.x"
now() { date -u +%Y-%m-%dT%H:%M:%SZ; }
refuse() {
  echo "$*" >&2
  exit 1
}
# <a service> [<another filter>]: its containers on this host.
tasks() { docker ps -q --filter "label=com.docker.swarm.service.name=$1" ${2:+--filter "$2"}; }

# Starts 0.x's API and waits, for a minute and a half, until it is healthy.
start_old() {
  docker service scale --detach "$OLD_API_SERVICE=1" >/dev/null
  for _ in $(seq 1 45); do
    [ -z "$(tasks "$OLD_API_SERVICE" health=healthy)" ] || return 0
    sleep 2
  done
  echo "0.x's API was started and is not healthy after a minute and a half: look at its log on the server." >&2
  return 1
}

docker service inspect "$OLD_API_SERVICE" >/dev/null 2>&1 || refuse "The service OLD_API_SERVICE names is not there: nothing was changed."

if [ "${1:-}" = --back ]; then
  is_switched || refuse "The proxy leads to 0.x already: nothing was changed."
  sudo test -f "$old_conf" || refuse "The conf of 0.x that the move kept in STACK_DIR is gone: nothing was changed."
  start_old || refuse "The proxy was left alone, and people still use the new version."
  copy=$(mktemp)
  trap 'rm -f "$copy"' EXIT
  # shellcheck disable=SC2024 # the copy is ours, and only reading takes sudo
  sudo cat "$old_conf" >"$copy"
  bash "$here/nginx-conf.sh" "$copy"
  echo "People use 0.x again since $(now). Whoever signed up with the new version is not in it: docs/runbooks/first-deploy.md, \"Go back to 0.x\"."
  exit 0
fi
[ $# -eq 0 ] || { echo "usage: move-accounts.sh [--back]" >&2; exit 2; }

# ---------------------------------------------------------------------------------- what can be asked while 0.x serves
! is_switched || refuse "The proxy leads to the new version already, so the accounts have been moved: nothing was changed."
app=$(tasks "$service" health=healthy | head -n 1)
[ -n "$app" ] || refuse "The new version does not run, or is not healthy: run deploy:production first. Nothing was changed."
[ "$(docker inspect --format '{{.Config.Image}}' "$app")" = "$IMAGE" ] || refuse "Another version than this release's runs: run this release's deploy:production first. Nothing was changed."
docker exec "$app" wget -q -T 5 --spider "http://$OLD_STATIC_UPSTREAM/" || refuse "0.x's static files cannot be reached at OLD_STATIC_UPSTREAM: nothing was changed."

conf=$(mktemp)
trap 'rm -f "$conf"' EXIT
sh "$here/../nginx/render.sh" >"$conf"
bash "$here/nginx-conf.sh" --check "$conf"

docker exec "$app" node apps/api/dist/cli/mail-check.main.js || refuse "Nobody new could confirm an address, and the line above says why: nothing was changed."

import() { docker exec "$app" node apps/api/dist/cli/accounts-import.main.js "$@"; }
echo "Rehearsing the copy, while 0.x serves:"
import --rehearse || refuse "The copy would not work, and the line above says why: nothing was changed."

# ------------------------------------------------------------------------------------- from here people have to wait
copied=""
# shellcheck disable=SC2329 # the trap below calls it
back_to_old() {
  rm -f "$conf"
  if is_switched; then
    # nginx-conf.sh puts 0.x's conf back when it fails. That failed too, so nobody here knows what the proxy uses.
    echo "The move did not end as it should, and the proxy's conf is the new one. Look at /api/health of the live site: while it names a version, people use the new one, and its database is the only one with their accounts. Do not empty it." >&2
    start_old || true
    return
  fi
  echo "The move did not work: starting 0.x's API again. The proxy was not switched." >&2
  if start_old; then echo "0.x serves everybody again, as before." >&2; fi
  if [ -n "$copied" ]; then
    echo "The accounts $copied, and a second copy is refused: empty the new database before the next try (docs/runbooks/first-deploy.md, \"If it goes wrong\")." >&2
  fi
}
trap back_to_old EXIT
# A cancelled job as well: bash then lets the command it is in finish, and leaves by the trap above.
trap 'exit 130' INT
trap 'exit 143' TERM

since=$(now)
echo "$since: stopping 0.x's API."
sudo mkdir -p "$STACK_DIR"
sudo cp "$PROXY_CONF" "$old_conf"
docker service scale --detach "$OLD_API_SERVICE=0" >/dev/null
for _ in $(seq 1 30); do
  [ -n "$(tasks "$OLD_API_SERVICE")" ] || break
  sleep 2
done
[ -z "$(tasks "$OLD_API_SERVICE")" ] || refuse "0.x's API still runs a minute after it was stopped."

# A copy that fails leaves nothing behind. One that somebody cancels goes on in the container, and may have ended well.
copied="may have been copied"
import || {
  copied=""
  exit 1
}
copied="had been copied already"

# Half a switch would be worse than either end of it, so a job that is cancelled now is finished first.
trap '' INT TERM
bash "$here/nginx-conf.sh" "$conf"
trap 'rm -f "$conf"' EXIT
trap - INT TERM
echo "$(now): people use the new version. 0.x's API was stopped at $since: that is the time accounts:since takes, should you have to go back."

# Nobody is sent to it any more. But 0.x's static service, which still answers for open tabs, looks its name up as it
# starts, and a service without a container has none: it could not start again after a restart of the server.
start_old || echo "People are not affected. 0.x's static service needs that API to be there when it is started again, and so does the way back." >&2
