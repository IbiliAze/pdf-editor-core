#!/usr/bin/env bash
# Pins deploy/ci/stack.sh, with the real nginx-conf.sh and wait-for-stack.sh, on the made-up server of test-host.sh. Above
# all: nothing but a release's tag deploys, the first release leaves the proxy with 0.x, a later one takes its new conf,
# and the env file is asked about before anything changes and is never on a command line. Run by test:deploy:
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

host old_api old_web
expect 0 'the first release starts beside 0.x and leaves the proxy with it' stack.sh <<EXPECTED
$settings
$secret
$deploy
EXPECTED
untold
old_in_place
says 'nobody is sent to it'
for seen in asked secret; do
  grep -qx "DATABASE_URL=$marker" "$work/state/$seen" || fail "$seen: not the env file"
done

host old_api old_web new_pdf-editor-core
printf '# pdf-editor-core\nof the release before\n' >"$PROXY_CONF"
printf 'DATABASE_URL=%s\n' "$marker" >"$work/prod.env"
PROD_ENV="$work/prod.env" expect 0 'a later release, its variable of type File, brings its conf too' stack.sh <<EXPECTED
$settings
$secret
$deploy
$reload
EXPECTED
in_place "$work/new.conf"
cmp -s "$work/state/loaded" "$work/new.conf" || fail 'the proxy did not load the new conf'
grep -qx "DATABASE_URL=$marker" "$work/state/secret" || fail 'the secret does not hold the file'

host old_api old_web new_pdf-editor-core
printf '# pdf-editor-core\nof the release before\n' >"$PROXY_CONF"
cp "$PROXY_CONF" "$work/before.conf"
touch "$work/state/never-runs"
expect 1 'a release that does not come up leaves the conf before' stack.sh <<EXPECTED
$settings
$secret
$deploy
EXPECTED
in_place "$work/before.conf"

host old_api old_web
touch "$work/state/settings-refused"
expect 1 'settings the new version refuses stop the deploy before it begins' stack.sh <<EXPECTED
$settings
EXPECTED
says 'APP_ORIGIN: must be'
untold

host old_api old_web
touch "$work/state/proxy-refuses"
expect 1 'a conf the proxy refuses stops the deploy before it begins' stack.sh <<EXPECTED
$settings
EXPECTED
old_in_place

for ref in '' main v1.0 v1.0.0-rc.1 release-v1.0.0; do
  host old_api old_web
  CI_COMMIT_TAG=$ref IMAGE=registry.example/pdf-editor-core:$ref expect 1 "\"$ref\" is no release and deploys nothing" stack.sh </dev/null
  says 'nothing was changed'
done
host old_api old_web
CI_COMMIT_TAG=v1.0.1 expect 1 "another release's image deploys nothing" stack.sh </dev/null

# A correction of 1.0.0 that was tagged before anybody told the pipeline that it is the one to take over.
host old_api old_web
CI_COMMIT_TAG=v1.0.1 IMAGE=registry.example/pdf-editor-core:v1.0.1 expect 1 'a release that could not take over from 0.x is not begun' stack.sh </dev/null
says 'Set the CI variable MOVE_RELEASE to v1.0.1'
old_in_place

host old_api old_web
PROXY_NETWORK='' OLD_STATIC_UPSTREAM='' expect 1 'settings of the host that are missing are named, all at once' stack.sh </dev/null
says 'Missing CI variables: PROXY_NETWORK OLD_STATIC_UPSTREAM.'
