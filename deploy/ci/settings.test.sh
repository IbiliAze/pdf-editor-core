#!/usr/bin/env bash
# Pins what a missing CI variable does: it is named, at once and with all the others that are missing, never with a value.
# And that docs/runbooks/release.md says of every one what it is, because that page is where the error sends people. Run by
# test:deploy:
#
#   bash deploy/ci/settings.test.sh
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=deploy/ci/settings.sh
. "$here/settings.sh"
all=("${RUNNER_SETTINGS[@]}" "${HOST_SETTINGS[@]}" "${SECRET_SETTINGS[@]}")
unset "${all[@]}" CI_COMMIT_TAG

fail() {
  echo "FAIL $*" >&2
  exit 1
}

for variable in "${all[@]}"; do
  grep -q "^| \`$variable\`" "$here/../../docs/runbooks/release.md" || fail "docs/runbooks/release.md does not say what $variable is"
done
echo 'ok   every variable is described in docs/runbooks/release.md'

for variable in "${all[@]}"; do export "$variable=value-of-$variable"; done
bash "$here/settings.sh" release >/dev/null || fail 'refused with everything set'
unset POOL_RUNNER_TAG STACK_DIR QA_PASSWORD
export PROXY_CONF=''
said=$(bash "$here/settings.sh" release 2>&1) && fail 'four are missing, and it passed'
for variable in POOL_RUNNER_TAG STACK_DIR PROXY_CONF QA_PASSWORD; do [[ $said == *"$variable"* ]] || fail "$variable is missing and not named: $said"; done
[[ $said != *BUILD_RUNNER_TAG* && $said != *value-of* ]] || fail "it says more than it should: $said"
said=$(bash "$here/settings.sh" runners 2>&1) && fail 'a runner tag is missing, and it passed'
[[ $said == *': POOL_RUNNER_TAG.'* ]] || fail "the checks ask for more than the runners: $said"
said=$(CI_COMMIT_TAG=v1.0.0 bash "$here/settings.sh" release 2>&1) && fail 'four are missing, and it passed'
[[ $said == *'protect v*'* ]] || fail 'it does not say that a variable may be protected and the tag not'
echo 'ok   what is missing is named, all of it at once'
