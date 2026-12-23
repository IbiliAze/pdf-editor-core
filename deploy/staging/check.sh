#!/usr/bin/env bash
# The staging copy's own check (docs/runbooks/staging.md): what only a whole copy can show, before the suites spend their
# time on it. Prints a line for each thing it looked at, and exits 1 when one of them failed.
#
#   1. how the containers run, and that none of them can reach anything outside;
#   2. what visitors see (check.mjs), in a container on the copy's two networks;
#   3. that neither log has a token, a password or an address of the account that check.mjs made.
#
# It leaves the copy as it found it, so that it can be run again and the suites after it: the account is closed, and what
# was counted and sent meanwhile is cleared.
#
# Usage: check.sh <run-dir>     the directory given to up.sh
set -uo pipefail

[ $# -eq 1 ] && [ -f "$1/staging.env" ] || { echo "usage: check.sh <run-dir>, the directory that was given to up.sh" >&2; exit 2; }
run_dir="$(cd "$1" && pwd)"
here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=/dev/null # names only
. "$run_dir/staging.env"
node_image=node:26.12.1-alpine
status=0
ok() { echo "ok    $*"; }
bad() {
  echo "FAIL  $*"
  status=1
}

echo "Staging copy $STAGING_ID, $STAGING_IMAGE:"

# ------------------------------------------------------------------------------------------------ how it runs
user=$(docker exec "$STAGING_APP" id -u)
if [ "$user" = 1000 ]; then ok 'the image does not run as root'; else bad "the image runs as user $user"; fi
if docker exec "$STAGING_APP" sh -c 'touch /app/x || touch /app/client/x || touch /app/configs/x' 2>/dev/null; then bad 'the app can write into the image'; else ok 'nothing in the image can be written, and it runs all the same'; fi
if docker exec --user 1000 "$STAGING_APP" test -r /app/configs/.env; then ok 'the app can read its settings'; else bad 'the app cannot read its settings'; fi

# ------------------------------------------------------------------------------------------------ sealed
# The door's network is the one that must be open, to publish anything: up.sh takes the way out from the container.
for network in $(docker network ls --filter "label=$STAGING_LABEL" --format '{{.Name}}'); do
  [ "$network" = "pdf-editor-staging-$STAGING_ID-door" ] || [ "$(docker network inspect -f '{{.Internal}}' "$network")" = true ] || bad "the network $network has a way out"
done
# The same question of each container: does an address outside answer? One inside does, or the question proves nothing.
# shellcheck disable=SC2016 # the container's shell reads them
reach='nc -z -w 3 "$1" "$2" >/dev/null 2>&1'
sealed=0
for container in $(docker ps --filter "label=$STAGING_LABEL" --format '{{.Names}}'); do
  if ! docker exec "$container" sh -c "$reach" sh staging-copy 443; then
    bad "$container does not even reach the copy's nginx, so what it says of the outside means nothing"
  elif docker exec "$container" sh -c "$reach" sh 1.1.1.1 443 || docker exec "$container" sh -c "$reach" sh example.com 443; then
    bad "$container reaches the internet"
  else
    sealed=$((sealed + 1))
  fi
done
total=$(docker ps -q --filter "label=$STAGING_LABEL" | wc -l | tr -d ' ')
if [ "$sealed" = "$total" ] && [ "$total" -ge 5 ]; then ok "none of its $total containers reaches anything outside"; else bad "only $sealed of its $total containers were shown to be sealed"; fi
if docker run --rm --label "$STAGING_LABEL" "$node_image" sh -c "$reach" sh 1.1.1.1 443; then
  ok 'and from an ordinary network the same question is answered, so it is the right one'
else
  echo 'SKIP  this machine has no internet itself, so the line above shows only how the networks are made'
fi

# ------------------------------------------------------------------------------------------------ as visitors see it
check_dir="$run_dir/check"
rm -rf "$check_dir"
mkdir -p "$check_dir"
# The run's own user writes it, who need not be the container's.
chmod 777 "$check_dir"
# Every file that the two web servers have to give, as an address.
docker exec "$STAGING_APP" sh -c '
  cd /app/client/apps/client/public && find . -type f | sed "s|^\.|/app|"
  cd /app/client/apps/client/.next/static && find . -type f | sed "s|^\.|/app/_next/static|"
  cd /app/site/apps/site/public && find . -type f | sed "s|^\.||"
  cd /app/site/apps/site/.next/static && find . -type f | sed "s|^\.|/_next/static|"' >"$check_dir/paths.txt"
chmod 644 "$check_dir/paths.txt"
version=$(docker exec "$STAGING_APP" node -p "require('/app/package.json').version")
checker="pdf-editor-staging-$STAGING_ID-check"
docker rm -f "$checker" >/dev/null 2>&1
docker create --name "$checker" --network "$STAGING_NETWORK" --label "$STAGING_LABEL" --user "$(id -u):$(id -g)" --memory 256m \
  --env-file "$run_dir/staging.env" -e "EXPECTED_VERSION=$version" -e NODE_EXTRA_CA_CERTS=/cert.pem \
  -v "$STAGING_CA:/cert.pem:ro" -v "$here/check.mjs:/check.mjs:ro" -v "$check_dir:/check" \
  "$node_image" node /check.mjs >/dev/null
docker network connect "$STAGING_EDGE_NETWORK" "$checker"
docker start -a "$checker" || status=1
docker rm -f "$checker" >/dev/null 2>&1

# ------------------------------------------------------------------------------------------------ the logs
docker logs "$STAGING_APP" >"$check_dir/app.log" 2>&1
docker logs "$STAGING_NGINX" >"$check_dir/nginx.log" 2>&1
if [ ! -s "$check_dir/planted.txt" ]; then
  bad 'the logs were not searched: the account was not made'
elif ! grep -q '"GET /app/verify HTTP/1.1" 200 ' "$check_dir/nginx.log"; then
  bad 'the access log does not have the opening of the link, so searching it proves nothing'
elif grep -qFf "$check_dir/planted.txt" "$check_dir/app.log" "$check_dir/nginx.log"; then
  bad "a log has a token, a password, a session or an email address: $(grep -lFf "$check_dir/planted.txt" "$check_dir/app.log" "$check_dir/nginx.log" | xargs -n 1 basename | tr '\n' ' ')"
else
  ok 'neither log has the token, the password, the session or the address'
fi
if grep -qE 'EROFS|EACCES|EPERM|UnhandledPromise|Error:' "$check_dir/app.log"; then
  bad "the app's log has errors: $(grep -m 2 -E 'EROFS|EACCES|EPERM|UnhandledPromise|Error:' "$check_dir/app.log")"
else
  ok "the app's log has no errors"
fi
rm -rf "$check_dir"

# As it was: nobody counted. The mailbox check.mjs has emptied.
docker exec "$STAGING_PG" psql -q -v ON_ERROR_STOP=1 -U pdf_editor -d pdf_editor -c 'TRUNCATE attempt_counters' || bad 'what was counted could not be cleared'

if [ "$status" = 0 ]; then echo 'The copy is as it should be.'; else echo 'Something above failed.' >&2; fi
exit "$status"
