#!/usr/bin/env bash
# Waits until every service of a stack runs one version and its update has settled, and fails if any did not end
# there. Copied from mytcha-ui, which has it from smartzone-core and ticketops-api.
#
# `docker stack deploy` returns as soon as Swarm accepts the new specs. Each service then updates on its own: a new
# task must pass its healthcheck and stay up for update_config's `monitor`, or Swarm puts that service's previous spec
# back (`failure_action: rollback`). So a deploy has worked only when every service runs the new version.
#
# Usage: wait-for-stack.sh <stack> <version> [seconds] [service...]
#   seconds: how long to wait for services that are still moving, 600 by default.
#   service: wait for these services only (full names, <stack>_<service>), not every service of the stack. pdf-editor
#            waits for its API only: the editor is a stock nginx image, which no pipeline tags.
set -euo pipefail

stack=$1 version=$2 timeout=${3:-600}
shift $(($# < 3 ? $# : 3))
deadline=$(($(date +%s) + timeout))

# The tag of an image reference, with any digest dropped: registry.gitlab.com/…/api:123@sha256:… is 123.
image_tag() {
  local ref=${1%@*}
  echo "${ref##*:}"
}

# "ok", "wait", or "failed: <why>" for one service.
service_state() {
  local s=$1 image state tag tasks img current
  image=$(docker service inspect "$s" --format '{{.Spec.TaskTemplate.ContainerSpec.Image}}')
  state=$(docker service inspect "$s" --format '{{if .UpdateStatus}}{{.UpdateStatus.State}}{{end}}')
  tag=$(image_tag "$image")
  case "$state" in
    updating | rollback_started)
      echo wait
      return
      ;;
    paused | rollback_paused)
      echo "failed: its update is $state"
      return
      ;;
  esac
  # Nothing is decided until every task meant to run is running the spec's version. Right after `docker stack deploy`
  # the update may not have started, and the old task is still the running one; after Swarm rolls back, the old
  # version's task may still be starting.
  tasks=$(docker service ps "$s" --filter desired-state=running --format '{{.Image}} {{.CurrentState}}')
  if [ -z "$tasks" ]; then
    echo wait
    return
  fi
  while read -r img current _; do
    if [ "$(image_tag "$img")" != "$tag" ] || [ "$current" != Running ]; then
      echo wait
      return
    fi
  done <<<"$tasks"
  if [ "$tag" != "$version" ]; then
    if [ "$state" = rollback_completed ]; then
      echo "failed: Swarm rolled it back to $tag"
    else
      echo "failed: it runs $tag"
    fi
    return
  fi
  echo ok
}

if [ $# -gt 0 ]; then
  services=$(printf '%s\n' "$@" | sort)
  for s in $services; do
    docker service inspect "$s" >/dev/null 2>&1 || {
      echo "The stack $stack has no service $s." >&2
      exit 1
    }
  done
  what="$(echo $services | sed 's/ /, /g')"
else
  services=$(docker stack services "$stack" --format '{{.Name}}' | sort)
  what="Every service of $stack"
fi
if [ -z "$services" ]; then
  echo "The stack $stack has no services." >&2
  exit 1
fi

while :; do
  pending=() failed=()
  for s in $services; do
    result=$(service_state "$s")
    case "$result" in
      ok) ;;
      wait) pending+=("$s") ;;
      *) failed+=("$s: ${result#failed: }") ;;
    esac
  done
  # Fail only once nothing is still moving, so the log shows how every service ended.
  if [ "${#pending[@]}" -eq 0 ] || [ "$(date +%s)" -ge "$deadline" ]; then
    break
  fi
  sleep 5
done

if [ "${#pending[@]}" -eq 0 ] && [ "${#failed[@]}" -eq 0 ]; then
  echo "$what runs $version."
  exit 0
fi

for f in "${failed[@]}"; do echo "FAILED  $f" >&2; done
for p in "${pending[@]}"; do echo "PENDING $p: still updating after ${timeout}s" >&2; done
for s in $services; do
  echo "--- $s" >&2
  docker service ps "$s" --no-trunc --format '{{.Name}}  {{.Image}}  {{.CurrentState}}  {{.Error}}' | head -n 4 >&2
done
exit 1
