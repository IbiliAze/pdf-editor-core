#!/usr/bin/env bash
# Pins deploy/ci/wait-for-stack.sh against a fake `docker` that plays one service in each state a deploy can end in.
# Above all: a deploy whose new task did not stay up fails, even when Swarm rolled back to the same version, as on a
# retried deploy that only changes a setting. Run by test:deploy:
#
#   bash deploy/ci/wait-for-stack.test.sh
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir "$work/bin"

# The fake reads the service's state from files the case writes: its image, update state and when that update started, the
# secrets its spec names, its running tasks and the secrets those were made with.
cat >"$work/bin/docker" <<'FAKE'
#!/usr/bin/env bash
state="$FAKE_STATE"
case "$1 $2" in
  "service inspect")
    [ "$3" = "$(cat "$state/name")" ] || exit 1
    case "$*" in
      *ContainerSpec.Image*) cat "$state/image" ;;
      *UpdateStatus.State*) cat "$state/update" ;;
      *StartedAt*) cat "$state/started" ;;
      *Secrets*) cat "$state/secrets" ;;
    esac
    ;;
  "inspect --type") cat "$state/task-secrets" ;;
  "service ps")
    case "$*" in
      *--no-trunc*) echo "the task's last state" ;;
      *' -q '*) echo task ;;
      *) cat "$state/tasks" ;;
    esac
    ;;
esac
FAKE
chmod +x "$work/bin/docker"

NOW=$(date +%s)
# One service: <image tag> <update state> <seconds since this deploy began that the update started, or empty>
# <secrets its spec names> <its running tasks, as "image state" lines> [<secrets the task has, when not its spec's>].
service() {
  mkdir -p "$work/state"
  echo app_pdf-editor-core >"$work/state/name"
  echo "registry.example/pdf-editor-core:$1" >"$work/state/image"
  echo "$2" >"$work/state/update"
  if [ -n "$3" ]; then echo $((NOW + $3)) >"$work/state/started"; else : >"$work/state/started"; fi
  echo "$4" >"$work/state/secrets"
  printf '%s\n' "$5" >"$work/state/tasks"
  echo "${6-$4}" >"$work/state/task-secrets"
}

expect() {
  want="$1" name="$2" pattern="$3"
  set +e
  PATH="$work/bin:$PATH" FAKE_STATE="$work/state" ENV_SECRET=pdf-editor-core-env-200 DEPLOY_STARTED_AT=$NOW \
    bash "$here/wait-for-stack.sh" app_pdf-editor-core v1.0.1 0 >"$work/out.txt" 2>&1
  got=$?
  set -e
  [ "$got" -eq "$want" ] || { echo "FAIL $name: exit $got, wanted $want" >&2; cat "$work/out.txt" >&2; exit 1; }
  grep -q "$pattern" "$work/out.txt" || { echo "FAIL $name: the output does not say \"$pattern\"" >&2; cat "$work/out.txt" >&2; exit 1; }
  echo "ok   $name (exit $got)"
}

RUNNING='registry.example/pdf-editor-core:v1.0.1 Running 2 minutes ago'

service v1.0.1 completed 1 'pdf-editor-core-env-200' "$RUNNING"
expect 0 'a finished update with this deploy'\''s settings passes' 'app_pdf-editor-core runs v1.0.1.'

service v1.0.1 rollback_completed 1 'pdf-editor-core-env-199' "$RUNNING"
expect 1 'a rollback to the same version fails, and says so' 'rolled it back to the settings it had before'

service v1.0.0 rollback_completed 1 'pdf-editor-core-env-199' 'registry.example/pdf-editor-core:v1.0.0 Running 1 minute ago'
expect 1 'a rollback to the version before fails' 'rolled it back'

service v1.0.1 updating 1 'pdf-editor-core-env-200' "$RUNNING"
expect 1 'an update still going when the time is up fails as pending' 'PENDING app_pdf-editor-core'

service v1.0.1 rollback_completed -3600 'pdf-editor-core-env-200' "$RUNNING"
expect 1 'the last deploy'\''s rollback, before this update began, is not taken for this one' 'PENDING app_pdf-editor-core'

service v1.0.1 paused 1 'pdf-editor-core-env-200' "$RUNNING"
expect 1 'a paused update fails' 'its update is paused'

service v1.0.1 '' '' 'pdf-editor-core-env-200' "$RUNNING"
expect 0 'a service made by this deploy, with no update yet, passes once it runs' 'app_pdf-editor-core runs v1.0.1.'

# Swarm forgets the last update when it accepts a spec, and begins the next a moment later.
service v1.0.1 '' '' 'pdf-editor-core-env-200' "$RUNNING" 'pdf-editor-core-env-199'
expect 1 'the task of the deploy before, on the same version, is not taken for this one'\''s' 'PENDING app_pdf-editor-core'

service v1.0.1 '' '' 'pdf-editor-core-env-200' "$RUNNING"
echo another >"$work/state/name"
expect 1 'a service that is not there fails at once' 'There is no service'

# Without ENV_SECRET the version alone decides.
service v1.0.1 '' '' 'pdf-editor-core-env-200' "$RUNNING"
set +e
PATH="$work/bin:$PATH" FAKE_STATE="$work/state" bash "$here/wait-for-stack.sh" app_pdf-editor-core v1.0.1 0 >"$work/out.txt" 2>&1
got=$?
set -e
[ "$got" -eq 0 ] || { echo "FAIL without ENV_SECRET: exit $got" >&2; cat "$work/out.txt" >&2; exit 1; }
echo "ok   without ENV_SECRET the version alone decides (exit 0)"
