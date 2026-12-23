#!/usr/bin/env bash
# Pins deploy/ci/stack.sh, with the real nginx-conf.sh and wait-for-stack.sh, on the made-up server of test-host.sh. Above
# all: nothing but a release's tag deploys, the proxy gets the new conf last and whole or keeps the one before, and the env
# file is asked about before anything changes and is never on a command line. Run by test:deploy:
#
#   bash deploy/ci/stack.test.sh
# shellcheck source=deploy/ci/test-host.sh
. "$(dirname "$0")/test-host.sh"

# Assembled here, so that no scanner takes this file for one that holds a password.
marker="not-a-secret-$RANDOM$RANDOM"
export PROD_ENV="DATABASE_URL=$marker"
untold() { ! grep -q "$marker" "$work/state/calls" "$work/out.txt" || fail 'the env file is on a command line or in the log'; }

settings="run --rm -i --network none --entrypoint node $IMAGE deploy/check-settings.cjs"
secret='secret create --label pdf-editor.env=true pdf-editor-core-env-200 -'
deploy="stack deploy --with-registry-auth --resolve-image never -c $root/deploy/ci/../docker/pdf-editor-core.yml new"
reload='exec proxy nginx -s reload'

whole="$settings
$secret
$deploy
$reload"

host
expect 0 'a release starts, and then the proxy gets its conf' stack.sh <<<"$whole"
untold
says 'v1.0.0 is live.'
in_place "$work/new.conf"
cmp -s "$work/state/loaded" "$work/new.conf" || fail 'the proxy did not load the new conf'
for seen in asked secret; do
  grep -qx "DATABASE_URL=$marker" "$work/state/$seen" || fail "$seen: not the env file"
done

host
printf 'DATABASE_URL=%s\n' "$marker" >"$work/prod.env"
PROD_ENV="$work/prod.env" expect 0 'the same with a variable of type File' stack.sh <<<"$whole"
untold
grep -qx "DATABASE_URL=$marker" "$work/state/secret" || fail 'the secret does not hold the file'

host
touch "$work/state/never-runs"
expect 1 'a release that does not come up leaves the conf before' stack.sh <<EXPECTED
$settings
$secret
$deploy
EXPECTED
before_in_place

host
touch "$work/state/settings-refused"
expect 1 'settings the new version refuses stop the deploy before it begins' stack.sh <<EXPECTED
$settings
EXPECTED
says 'APP_ORIGIN: must be'
untold
before_in_place

host
touch "$work/state/proxy-refuses"
expect 1 'a conf the proxy refuses stops the deploy before it begins' stack.sh <<EXPECTED
$settings
EXPECTED
says 'nginx -t failed'
before_in_place

# What goes wrong with the proxy once the new version runs. It then stays behind the conf of the release before.
host
touch "$work/state/proxy-refuses-later"
expect 1 'a conf refused after the deploy is taken back, and nginx is not reloaded' stack.sh <<EXPECTED
$settings
$secret
$deploy
EXPECTED
says 'nginx -t failed'
before_in_place

# The running nginx finds a fault that its own test does not, and tells its log.
host
touch "$work/state/not-taken-up"
expect 1 'a conf the proxy does not take up is taken back' stack.sh <<EXPECTED
$whole
$reload
EXPECTED
says 'did not take the new conf up'
before_in_place

host
touch "$work/state/no-workers"
expect 1 'a proxy whose workers cannot be seen is not reloaded' stack.sh <<EXPECTED
$settings
$secret
$deploy
EXPECTED
says 'cannot be seen'
before_in_place

# A cancel that comes in the middle of the switch is too late to be half of one.
host
touch "$work/state/cancelled-late"
expect 143 'a job cancelled during the switch leaves the new conf, in the folder and in use' stack.sh <<<"$whole"
# stack.sh is gone at once, and the switch ends by itself. `sleep` is a stand-in here, and this needs the real one.
for _ in $(seq 1 200); do
  kill -0 "$(cat "$work/state/switching")" 2>/dev/null || break
  command -p sleep 0.05
done
! kill -0 "$(cat "$work/state/switching")" 2>/dev/null || fail 'the switch does not end'
in_place "$work/new.conf"
cmp -s "$work/state/loaded" "$work/new.conf" || fail 'the proxy does not use the new conf'

for ref in '' main v1.0 v1.0.0-rc.1 release-v1.0.0; do
  host
  CI_COMMIT_TAG=$ref IMAGE=registry.example/pdf-editor-core:$ref expect 1 "\"$ref\" is no release and deploys nothing" stack.sh </dev/null
  says 'nothing was changed'
done
host
CI_COMMIT_TAG=v1.0.1 expect 1 "another release's image deploys nothing" stack.sh </dev/null

# Somebody has gone back to 0.x. The new service would be put in front of people without the accounts made there since.
host
echo '# the conf of 0.x' >"$PROXY_CONF"
expect 1 'nothing is deployed while the proxy leads to 0.x' stack.sh </dev/null
says 'cannot move the accounts: nothing was changed'
[ "$(cat "$PROXY_CONF")" = '# the conf of 0.x' ] || fail "0.x's conf is not in place"

host
PROXY_NETWORK='' OLD_STATIC_UPSTREAM='' expect 1 'settings of the host that are missing are named, all at once' stack.sh </dev/null
says 'Missing CI variables: PROXY_NETWORK OLD_STATIC_UPSTREAM.'
