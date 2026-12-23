#!/usr/bin/env bash
# Waits until a service runs one version and its update has settled, and fails if it did not end there.
#
# `docker stack deploy` returns as soon as Swarm accepts the new spec. The service then updates on its own: a new task
# must pass its healthcheck and stay up for update_config's `monitor`, or Swarm puts the previous spec back
# (`failure_action: rollback`). So a deploy has worked only when the service runs the new version.
#
# The version alone cannot tell a retried deploy, which changes only a setting, from its rollback: both run the same
# version. So stack.sh names this deploy's env secret (ENV_SECRET, a new one each job) and when it began
# (DEPLOY_STARTED_AT, epoch seconds). With them, the service has deployed only once its spec names that secret and its
# update, begun after this deploy, has finished. A rollback puts the spec from before back, with the secret before.
# wait-for-stack.test.sh holds this.
#
# Usage: wait-for-stack.sh <service> <version> [seconds]
#   seconds: how long to wait while it is still moving, 600 by default.
set -euo pipefail

service=$1 version=$2 timeout=${3:-600}
deadline=$(($(date +%s) + timeout))

# The tag of an image reference, with any digest dropped: pdf-editor-core:v1.0.0@sha256:… is v1.0.0.
image_tag() {
  local ref=${1%@*}
  echo "${ref##*:}"
}

# "ok", "wait", or "failed: <why>" for one service.
service_state() {
  local s=$1 image state started secrets tag tasks img current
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
  if [ -n "${ENV_SECRET:-}" ]; then
    secrets=$(docker service inspect "$s" --format '{{range .Spec.TaskTemplate.ContainerSpec.Secrets}}{{.SecretName}} {{end}}')
    started=$(docker service inspect "$s" --format '{{if .UpdateStatus}}{{if .UpdateStatus.StartedAt}}{{.UpdateStatus.StartedAt.Unix}}{{end}}{{end}}')
    # An update that began before this deploy is the last deploy's, whatever it says: this one has not started yet.
    if [ -n "$started" ] && [ -n "${DEPLOY_STARTED_AT:-}" ] && [ "$started" -lt "$DEPLOY_STARTED_AT" ]; then
      echo wait
      return
    fi
    if [[ " $secrets " != *" $ENV_SECRET "* ]]; then
      if [ "$state" = rollback_completed ]; then
        echo "failed: Swarm rolled it back to the settings it had before ($tag): the new task did not stay up. docker service logs $s says why, such as a setting the app refused"
      else
        echo wait
      fi
      return
    fi
  fi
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
  # Swarm forgets the last update when it accepts a spec, and begins the next a moment later. In between nothing above
  # tells the task of the deploy before, on the same version, from this one's: only the secret it was made with does.
  if [ -n "${ENV_SECRET:-}" ]; then
    while read -r secrets; do
      if [[ " $secrets " != *" $ENV_SECRET "* ]]; then
        echo wait
        return
      fi
    done < <(docker service ps "$s" -q --filter desired-state=running |
      xargs docker inspect --type task --format '{{range .Spec.ContainerSpec.Secrets}}{{.SecretName}} {{end}}')
  fi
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

docker service inspect "$service" >/dev/null 2>&1 || { echo "There is no service $service." >&2; exit 1; }

while :; do
  result=$(service_state "$service")
  [ "$result" = wait ] && [ "$(date +%s)" -lt "$deadline" ] || break
  sleep 5
done

case "$result" in
  ok)
    echo "$service runs $version."
    exit 0
    ;;
  wait) echo "PENDING $service: still updating after ${timeout}s" >&2 ;;
  *) echo "FAILED  $service: ${result#failed: }" >&2 ;;
esac
docker service ps "$service" --no-trunc --format '{{.Name}}  {{.Image}}  {{.CurrentState}}  {{.Error}}' | head -n 4 >&2
exit 1
