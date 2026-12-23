#!/usr/bin/env bash
# Pins deploy/ci/move-accounts.sh on the made-up server of test-host.sh. It is the step that happens once, on people's
# accounts, and cannot be tried on the server: whatever fails before 0.x's API stops changes nothing, whatever fails
# after starts it again and leaves the proxy alone, and the proxy is switched last, whole or not at all. Run by
# test:deploy:
#
#   bash deploy/ci/move-accounts.test.sh
# shellcheck source=deploy/ci/test-host.sh
. "$(dirname "$0")/test-host.sh"

mail="exec task-of-new_pdf-editor-core node apps/api/dist/cli/mail-check.main.js"
node="exec task-of-new_pdf-editor-core node apps/api/dist/cli/accounts-import.main.js"
stop='service scale --detach old_api=0'
start='service scale --detach old_api=1'
reload='exec proxy nginx -s reload'
ready() { host old_api old_web new_pdf-editor-core; }

ready
whole="$mail
$node --rehearse
$stop
$node
$reload
$start"
expect 0 "moves the accounts while nobody can write, switches, and lets 0.x's API stand by" move-accounts.sh <<<"$whole"
in_place "$work/new.conf"
cmp -s "$work/state/loaded" "$work/new.conf" || fail 'the proxy does not use the new conf'
[ "$(cat "$STACK_DIR/proxy-conf-of-0.x")" = "$OLD_CONF" ] || fail "0.x's conf was not kept"
says "0.x's API was stopped at"

# A cancel that comes in the middle of the switch is too late to be half of one.
ready
touch "$work/state/cancelled-late"
expect 0 'a job cancelled during the switch finishes it' move-accounts.sh <<<"$whole"
in_place "$work/new.conf"
cmp -s "$work/state/loaded" "$work/new.conf" || fail 'the proxy does not use the new conf'
! grep -qE 'did not work|empty the new database' "$work/out.txt" || fail 'it worked, and it says otherwise'

ready
touch "$work/state/old-comes-back-ill"
expect 0 "the move stands when 0.x's API does not stand by" move-accounts.sh <<<"$whole"
says 'People are not affected.'
in_place "$work/new.conf"

# From there, the way back.
rm "$work/state/unhealthy-old_api" "$work/state/old-comes-back-ill"
: >"$work/state/calls"
expect 0 "--back starts 0.x's API, then gives the proxy its conf" move-accounts.sh --back <<EXPECTED
$start
$reload
EXPECTED
old_in_place

: >"$work/state/calls"
expect 1 '--back on a proxy that leads to 0.x changes nothing' move-accounts.sh --back </dev/null

ready
cp "$work/new.conf" "$PROXY_CONF"
mkdir -p "$STACK_DIR"
echo "$OLD_CONF" >"$STACK_DIR/proxy-conf-of-0.x"
echo 0 >"$work/state/services/old_api"
touch "$work/state/old-comes-back-ill"
expect 1 '--back does not switch to an API that is not healthy' move-accounts.sh --back <<EXPECTED
$start
EXPECTED
in_place "$work/new.conf"

refused() { # <what the case is>, <what is said>, [<calls>]
  expect 1 "$1" move-accounts.sh <<<"${3:-}"
  says "$2"
  old_in_place
  [ "$(cat "$work/state/services/old_api")" = 1 ] || fail "0.x's API does not run"
}
# `expect` compares with stdin, and no call at all is an empty file.
nothing() {
  expect 1 "$1" move-accounts.sh </dev/null
  says "$2"
}

ready
rm "$work/state/services/new_pdf-editor-core"
nothing 'refused before the release runs' 'run deploy:production first'
ready
touch "$work/state/unhealthy-new_pdf-editor-core"
nothing 'refused while the release is not healthy' 'is not healthy'
ready
touch "$work/state/another-version"
nothing 'refused when another version runs' 'Another version'
ready
touch "$work/state/no-old-files"
nothing "refused when 0.x's static files cannot be reached" 'OLD_STATIC_UPSTREAM'
ready
rm "$work/state/services/old_api"
nothing "refused when 0.x's API is not there" 'OLD_API_SERVICE'
ready
touch "$work/state/proxy-refuses"
nothing 'refused when the proxy refuses the conf' 'nginx -t failed'
old_in_place
ready
cp "$work/new.conf" "$PROXY_CONF"
nothing 'refused a second time' 'have been moved'
ready
STACK_DIR='' OLD_API_SERVICE='' nothing 'missing settings are named' 'Missing CI variables: STACK_DIR OLD_API_SERVICE.'

ready
touch "$work/state/mail-refused"
refused 'a mail server that refuses the password is found before anything stops' 'EAUTH' "$mail"

ready
touch "$work/state/rehearsal-fails"
refused 'a copy that would not work is found before anything stops' 'Two accounts share an address.' "$mail
$node --rehearse"

after="$mail
$node --rehearse
$stop
$node
$start"
ready
touch "$work/state/import-fails"
refused "a copy that fails starts 0.x's API again" '0.x serves everybody again' "$after"
! grep -q 'empty the new database' "$work/out.txt" || fail 'nothing was copied, and it says so'

ready
touch "$work/state/cancelled"
expect 143 "a job cancelled during the copy starts 0.x's API again" move-accounts.sh <<<"$after"
says '0.x serves everybody again'
says 'may have been copied'
old_in_place

ready
touch "$work/state/proxy-refuses-later"
refused "a conf refused after the copy starts 0.x's API again" 'empty the new database' "$after"

# The running nginx finds a fault that its own test does not, and tells its log.
ready
touch "$work/state/not-taken-up"
refused "a conf the proxy does not take up starts 0.x's API again" 'did not take the new conf up' "$mail
$node --rehearse
$stop
$node
$reload
$reload
$start"
says 'had been copied already'

ready
touch "$work/state/no-workers"
refused 'a proxy whose workers cannot be seen is not reloaded' 'cannot be seen' "$after"

ready
touch "$work/state/will-not-stop"
refused "an API that will not stop means nothing is copied" 'still runs a minute after' "$mail
$node --rehearse
$stop
$start"
