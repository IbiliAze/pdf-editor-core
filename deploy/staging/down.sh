#!/usr/bin/env bash
# Removes one staging copy (docs/runbooks/staging.md): every container labelled pdf-editor.staging=<id>, the suites' and
# the checks' included, with their volumes, then its networks, then the run directory. It can be run twice, and after an
# up.sh that stopped halfway: the staging jobs run it in after_script, whatever happened before.
#
# Usage: down.sh <id> [<run-dir>]
#   <run-dir>  deleted only when up.sh made it, which its marker says (.pdf-editor-staging).
set -uo pipefail

[ $# -ge 1 ] && [ $# -le 2 ] || { echo "usage: down.sh <id> [<run-dir>]" >&2; exit 2; }
id="$1"
run_dir="${2:-}"
[[ "$id" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] || { echo "Not a staging copy's id: $id" >&2; exit 2; }
filter="label=pdf-editor.staging=$id"

containers="$(docker ps -aq --filter "$filter")"
# shellcheck disable=SC2086 # one id a word
[ -z "$containers" ] || docker rm -f -v $containers >/dev/null
networks="$(docker network ls -q --filter "$filter")"
# shellcheck disable=SC2086
[ -z "$networks" ] || docker network rm $networks >/dev/null

if [ -n "$run_dir" ] && [ -d "$run_dir" ]; then
  if [ -f "$run_dir/.pdf-editor-staging" ]; then
    rm -rf "$run_dir"
  else
    echo "$run_dir was not made by up.sh: left as it is." >&2
  fi
fi

left="$(docker ps -aq --filter "$filter" && docker network ls -q --filter "$filter")" || { echo "Docker does not say whether anything of staging copy $id is left." >&2; exit 1; }
[ -z "$left" ] || { echo "Something of staging copy $id is left: $(echo "$left" | tr '\n' ' ')" >&2; exit 1; }
echo "Staging copy $id removed."
