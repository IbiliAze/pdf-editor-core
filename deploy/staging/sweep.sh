#!/usr/bin/env bash
# Removes the staging copies that a dead job left behind (docs/runbooks/staging.md): every container labelled
# pdf-editor.staging that was started more than STAGING_MAX_AGE seconds ago, then every network as old that nothing uses.
# up.sh runs it first, so that a runner never fills up. Nothing without the label is touched.
#
# That is three hours where CI is set, far past the longest staging job, and a day elsewhere, where a person may be working
# against a copy.
#
# Usage: sweep.sh
set -uo pipefail

max_age="${STAGING_MAX_AGE:-$([ -n "${CI:-}" ] && echo 10800 || echo 86400)}"
oldest=$(($(date +%s) - max_age))

docker ps -a --filter label=pdf-editor.staging --format '{{.ID}} {{.Label "pdf-editor.staging.started"}} {{.Names}}' |
  while read -r container started name; do
    [[ "$started" =~ ^[0-9]+$ ]] && [ "$started" -lt "$oldest" ] || continue
    echo "Sweeping $name, which an old staging copy left."
    docker rm -f -v "$container" >/dev/null
  done

docker network ls -q --filter label=pdf-editor.staging |
  while read -r network; do
    read -r started used name < <(docker network inspect -f '{{index .Labels "pdf-editor.staging.started"}} {{len .Containers}} {{.Name}}' "$network" 2>/dev/null) || continue
    [[ "$started" =~ ^[0-9]+$ ]] && [ "$started" -lt "$oldest" ] && [ "$used" = 0 ] || continue
    echo "Sweeping $name, which an old staging copy left."
    docker network rm "$network" >/dev/null 2>&1 || true
  done
exit 0
