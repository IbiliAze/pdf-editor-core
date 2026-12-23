#!/usr/bin/env bash
# The CI variables that a pipeline needs, by name, and the check that they are there. This repository is public, so nothing
# that belongs to the server or the runners is written in it: docs/runbooks/release.md says what each variable is, and
# deploy/ci/settings.test.sh that it says so of every one.
#
#   settings.sh runners    names the runner tags that are missing, and exits 1. The first job of every pipeline.
#   settings.sh release    the same for everything a release needs, before it builds anything.
#   . settings.sh          gives a script `need`, for the ones it uses itself.
#
# All that are missing are named at once, and never a value.
# shellcheck disable=SC2034 # read by whoever sources this

RUNNER_SETTINGS=(BUILD_RUNNER_TAG POOL_RUNNER_TAG PI_RUNNER_TAG SAST_RUNNER_TAG DAST_RUNNER_TAG DEPLOY_RUNNER_TAG)
# Only `accounts:back` in the pipeline of v1.0.0 still reads STACK_DIR and OLD_API_SERVICE. It is the way back to 0.x, so
# they are asked for until 1.1.0.
HOST_SETTINGS=(STACK_NAME STACK_DIR PROXY_NETWORK DB_NETWORK PROXY_CONTAINER PROXY_CONF PROXY_LOCK OLD_STATIC_UPSTREAM OLD_API_SERVICE)
SECRET_SETTINGS=(PROD_ENV QA_EMAIL QA_PASSWORD)

# <variable>…: ends the script when one of them is missing or empty.
need() {
  local name missing=()
  for name in "$@"; do [ -n "${!name:-}" ] || missing+=("$name"); done
  [ "${#missing[@]}" -gt 0 ] || return 0
  echo "Missing CI variables: ${missing[*]}. docs/runbooks/release.md says what each of them is." >&2
  if [ -n "${CI_COMMIT_TAG:-}" ]; then
    echo "If they are set, they are protected and this tag is not: protect v* in Settings > Repository > Protected tags." >&2
  fi
  exit 1
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  set -euo pipefail
  case "${1:-}" in
    runners) need "${RUNNER_SETTINGS[@]}" ;;
    release) need "${RUNNER_SETTINGS[@]}" "${HOST_SETTINGS[@]}" "${SECRET_SETTINGS[@]}" ;;
    *) echo "usage: settings.sh runners|release" >&2; exit 2 ;;
  esac
  echo "Every variable is set."
fi
