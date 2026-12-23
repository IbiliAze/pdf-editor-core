#!/bin/sh
# Tests deploy/docker-entrypoint.sh: the real script, with a stand-in for `node` that records what it is asked to run and
# behaves as each case needs. In POSIX sh, so that CI runs both under the image's own shell (Alpine's), which is the one
# that has to forward the signals. Run by test:deploy:
#
#   sh deploy/ci/docker-entrypoint.test.sh
set -u

entrypoint="$(cd "$(dirname "$0")/.." && pwd)/docker-entrypoint.sh"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir "$work/bin"

# A migration fails its first $FAILING_RUNS runs. A server lives until it is told to stop, then takes $DRAIN seconds, as
# the API does with an answer it has begun; the one named in $DYING ends by itself instead, with $DYING_STATUS.
cat >"$work/bin/node" <<'STANDIN'
#!/bin/sh
case "$1" in
  */db/migrate.js)
    echo "migrate" >>"$LOG"
    [ "$(grep -c '^migrate$' "$LOG")" -gt "${FAILING_RUNS:-0}" ]
    exit
    ;;
  /app/apps/api/dist/main.js) name=api ;;
  /app/client/apps/client/server.js) name=client ;;
  /app/site/apps/site/server.js) name=site ;;
  *) echo "asked for $1" >>"$LOG"; exit 64 ;;
esac
told=""
trap 'told=yes' TERM
echo "$name up, PORT=${PORT:-} HOSTNAME=${HOSTNAME:-}" >>"$LOG"
if [ "$name" = "${DYING:-}" ]; then /bin/sleep 1; exit "$DYING_STATUS"; fi
while [ -z "$told" ]; do /bin/sleep 0.1; done
echo "$name told to stop" >>"$LOG"
[ "$name" != api ] || /bin/sleep "${DRAIN:-0}"
echo "$name gone" >>"$LOG"
STANDIN
chmod +x "$work/bin/node"

export LOG="$work/log"
failures=0
check() { # <what> <test arguments…>
  what=$1
  shift
  if [ "$@" ]; then
    echo "ok    $what"
  else
    echo "FAIL  $what: [ $* ]"
    sed 's/^/        /' "$LOG" "$work/out"
    failures=$((failures + 1))
  fi
}
count() { grep -c -- "$1" "$LOG"; }
said() { grep -c -- "$1" "$work/out"; }

# Starts the entrypoint in the background with the variables given, as the image sets them unless they say otherwise.
start() {
  : >"$LOG"
  env PATH="$work/bin:$PATH" HOSTNAME=0123456789ab PORT=5000 CLIENT_PORT=5001 SITE_PORT=5002 "$@" \
    sh "$entrypoint" >"$work/out" 2>&1 &
  pid=$!
}
# Waits for the entrypoint to end, for 30 seconds, and leaves its status in $status.
ended() {
  tries=0
  while kill -0 "$pid" 2>/dev/null && [ "$tries" -lt 300 ]; do
    tries=$((tries + 1))
    /bin/sleep 0.1
  done
  if kill -0 "$pid" 2>/dev/null; then
    kill -KILL "$pid"
    status="still running"
    return
  fi
  status=0
  wait "$pid" || status=$?
}
# Waits until all three servers are up, for 20 seconds.
all_up() {
  tries=0
  while [ "$(count ' up, ')" -lt 3 ] && [ "$tries" -lt 200 ]; do
    tries=$((tries + 1))
    /bin/sleep 0.1
  done
}

start
all_up
check "migrates before it starts anything" "$(head -n 1 "$LOG")" = migrate
check "the API keeps the image's port and the container's name" "$(count '^api up, PORT=5000 HOSTNAME=0123456789ab$')" -eq 1
check "the editor has a port of its own, on every address" "$(count '^client up, PORT=5001 HOSTNAME=0.0.0.0$')" -eq 1
check "the site has a port of its own, on every address" "$(count '^site up, PORT=5002 HOSTNAME=0.0.0.0$')" -eq 1
kill -TERM "$pid"
ended
check "a stop is no failure" "$status" = 0

start DRAIN=3
all_up
kill -TERM "$pid"
ended
check "a stop reaches all three" "$(count 'told to stop')" -eq 3
check "and waits for the API to finish what it has begun" "$(tail -n 1 "$LOG")" = "api gone"
check "without calling that a failure" "$status" = 0

start DRAIN=3
all_up
kill -TERM "$pid"
/bin/sleep 1.5
kill -TERM "$pid"
ended
check "a second signal does not cut the wait short" "$(tail -n 1 "$LOG")" = "api gone"

start FAILING_RUNS=2
all_up
check "tries a failed migration again, and goes on once it works" "$(count '^migrate$') $(count ' up, ')" = "3 3"
kill -TERM "$pid"
ended

start FAILING_RUNS=99
ended
check "gives a migration up after three runs" "$(count '^migrate$') $status" = "3 1"
check "and starts nothing on a database that is not migrated" "$(count ' up, ')" -eq 0

start RUN_MIGRATIONS=false FAILING_RUNS=99
all_up
check "RUN_MIGRATIONS=false leaves the database alone" "$(count '^migrate$') $(count ' up, ')" = "0 3"
kill -TERM "$pid"
ended

for name in api client site; do
  start DYING=$name DYING_STATUS=7 DRAIN=2
  ended
  check "$name ending ends the container, with its status" "$status" = 7
  check "$name ending stops the other two" "$(count 'gone')" -eq 2
  case $name in api) called=API ;; client) called=editor ;; *) called=$name ;; esac
  check "$name ending is said" "$(said "^The $called exited (status 7)")" -eq 1
done

start DYING=site DYING_STATUS=0
ended
check "a server that ends by itself has failed, whatever it says" "$status" = 1

start SITE_PORT=5001
ended
check "two servers on one port stop it before anything" "$status $(count .)" = "1 0"

if [ "$failures" -gt 0 ]; then
  echo "$failures failed" >&2
  exit 1
fi
