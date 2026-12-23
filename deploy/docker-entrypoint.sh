#!/bin/sh
# Migrate, then run the API, the editor and the public site side by side (docs/adrs/0001).
#
# There is no separate migration step in a deploy: every container migrates on start, and takes a Postgres advisory lock
# to do it. Swarm starts a container without waiting for the database, so the migration waits, in two ways that add up.
# The runner tries a database it cannot reach again for 90 seconds by itself (MIGRATION_RETRY in
# apps/api/src/db/run-migrations.ts), and fails anything else at once. Here a failed run is started again, 3 runs in all,
# 3 seconds apart. So a database that never comes is given up after about four and a half minutes, and a migration the
# data refuses after about ten seconds. The healthcheck's start period, in the Dockerfile, covers the longer wait.
# RUN_MIGRATIONS=false skips the step, for a migration being applied by hand.
#
# Any process exiting stops the others and the container, so Swarm restarts all of it rather than leaving part of it up.
# tini (the image's entrypoint) forwards SIGTERM here, and it is passed on: the API then answers what it has begun and
# sends the emails it has promised before it goes. The stack's stop_grace_period leaves time for that, and nothing here
# cuts it short.
set -e

API_PORT="${PORT:-5000}"
CLIENT_PORT="${CLIENT_PORT:-5001}"
SITE_PORT="${SITE_PORT:-5002}"
if [ "$API_PORT" = "$CLIENT_PORT" ] || [ "$API_PORT" = "$SITE_PORT" ] || [ "$CLIENT_PORT" = "$SITE_PORT" ]; then
  echo "The API (PORT $API_PORT), the editor (CLIENT_PORT $CLIENT_PORT) and the site (SITE_PORT $SITE_PORT) need different ports." >&2
  exit 1
fi

if [ "${RUN_MIGRATIONS:-true}" != "false" ]; then
  echo "Applying migrations…"
  runs=1
  until node /app/apps/api/dist/db/migrate.js; do
    if [ "$runs" -ge 3 ]; then
      echo "The database could not be migrated: giving up after $runs runs." >&2
      exit 1
    fi
    runs=$((runs + 1))
    sleep 3
  done
fi

stopping="" api="" client="" site=""
stop() {
  # shellcheck disable=SC2086 # one process id a word, and no word for a process not started yet
  kill -TERM $api $client $site 2>/dev/null || true
}
trap 'stopping=yes; stop' TERM INT

# Until all three are gone. A second signal cuts `wait` short, so it waits again.
finish() {
  while kill -0 "$api" 2>/dev/null || kill -0 "$client" 2>/dev/null || kill -0 "$site" 2>/dev/null; do
    wait || true
  done
}

# The API alone reads the env file, configs/.env under this working directory. Next binds to HOSTNAME, which Docker sets
# to the container's id.
node /app/apps/api/dist/main.js &
api=$!
PORT="$CLIENT_PORT" HOSTNAME=0.0.0.0 node /app/client/apps/client/server.js &
client=$!
PORT="$SITE_PORT" HOSTNAME=0.0.0.0 node /app/site/apps/site/server.js &
site=$!

# Wait for whichever exits first. `wait -n` is not in every sh, so poll.
while [ -z "$stopping" ] && kill -0 "$api" 2>/dev/null && kill -0 "$client" 2>/dev/null && kill -0 "$site" 2>/dev/null; do
  sleep 1
done

if [ -n "$stopping" ]; then
  # Again, for a process that started after the signal came.
  stop
  finish
  exit 0
fi

if ! kill -0 "$api" 2>/dev/null; then
  name=API pid=$api
elif ! kill -0 "$client" 2>/dev/null; then
  name=editor pid=$client
else
  name=site pid=$site
fi
status=0
wait "$pid" || status=$?
echo "The $name exited (status $status): stopping the container." >&2
stop
finish
# A server that ends by itself has failed, whatever it says.
[ "$status" -ne 0 ] || status=1
exit "$status"
