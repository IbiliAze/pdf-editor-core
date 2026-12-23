#!/usr/bin/env bash
# A server to try the deploy on: stand-ins for `docker`, `sudo`, `flock` and the clock, with one proxy and the service of
# the release before. stack.test.sh sources it. Every name in it is made up, because the server's own are not in this
# repository.
#
# What `docker` is asked goes to $work/state/calls. A case makes a step fail by touching a file in $work/state.
# shellcheck disable=SC2034 # read by whoever sources this
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir "$work/bin"

# A service is a file with its name.
cat >"$work/bin/docker" <<'FAKE'
#!/usr/bin/env bash
state="$FAKE/state"
printf '%s\n' "$*" >>"$state/calls"
case "$1 $2" in
  "ps -q") [ -e "$state/no-proxy" ] || echo proxy ;;
  "exec proxy")
    case "$*" in
      *'nginx -t')
        [ ! -e "$state/proxy-refuses" ] || { echo 'nginx: [emerg]' >&2; exit 1; }
        # The conf passes when it is asked about and not when it is put in place.
        [ ! -e "$state/proxy-refuses-later" ] || { rm "$state/proxy-refuses-later"; touch "$state/proxy-refuses"; }
        ;;
      # A proxy that takes a conf up starts new workers.
      *reload)
        [ -e "$state/not-taken-up" ] || { cp "$FAKE/proxy/ours.conf" "$state/loaded"; echo $(($(cat "$state/worker") + 1)) >"$state/worker"; }
        # Somebody cancels the job in the middle of the switch: the script that reloads, and the one that called it.
        [ ! -e "$state/cancelled-late" ] || { echo "$PPID" >"$state/switching"; kill -TERM "$PPID" "$(ps -o ppid= -p "$PPID" | tr -d ' ')"; }
        ;;
      *'nginx: worker process'*) [ -e "$state/no-workers" ] || cat "$state/worker" ;;
    esac
    ;;
  "run --rm")
    cat >"$state/asked"
    [ ! -e "$state/settings-refused" ] || { echo 'APP_ORIGIN: must be an https address' >&2; exit 1; }
    ;;
  "secret create") cat >"$state/secret" ;;
  "service inspect")
    [ -e "$state/services/$3" ] || exit 1
    case "$*" in
      *ContainerSpec.Image*) echo "$IMAGE" ;;
      *Secrets*) echo "$ENV_SECRET" ;;
    esac
    ;;
  "inspect --type") echo "$ENV_SECRET" ;;
  "service ps") [ "$4" != -q ] || { echo task; exit 0; }; if [ -e "$state/never-runs" ]; then echo "$IMAGE Starting"; else echo "$IMAGE Running"; fi ;;
  "stack deploy") touch "$state/services/new_pdf-editor-core" ;;
esac
FAKE
cat >"$work/bin/sudo" <<'FAKE'
#!/usr/bin/env bash
exec "$@"
FAKE
cat >"$work/bin/flock" <<'FAKE'
#!/usr/bin/env bash
FAKE
# Waiting costs no time: `sleep` moves the clock that `date` reads.
cat >"$work/bin/sleep" <<'FAKE'
#!/usr/bin/env bash
echo $(($(cat "$FAKE/state/clock") + $1)) >"$FAKE/state/clock"
FAKE
cat >"$work/bin/date" <<'FAKE'
#!/usr/bin/env bash
cat "$FAKE/state/clock"
FAKE
chmod +x "$work"/bin/*

export FAKE="$work" PATH="$work/bin:$PATH"
export IMAGE=registry.example/pdf-editor-core:v1.0.0 CI_COMMIT_TAG=v1.0.0 CI_JOB_ID=200
export STACK_NAME=new PROXY_NETWORK=proxy-net DB_NETWORK=db-net PROXY_CONTAINER=shared-proxy \
  PROXY_CONF="$work/proxy/ours.conf" PROXY_LOCK="$work/lock" OLD_STATIC_UPSTREAM=old-web:80
# A release's pipeline hands every job the real one, and no test is to read it.
unset PROD_ENV

BEFORE='# pdf-editor-core
of the release before'

# A server on which the release before is live.
host() {
  rm -rf "$work/state" "$work/proxy"
  mkdir -p "$work/state/services" "$work/proxy"
  echo 1000000 >"$work/state/clock"
  echo 100 >"$work/state/worker"
  : >"$work/state/calls"
  echo "$BEFORE" >"$PROXY_CONF"
  touch "$work/state/services/new_pdf-editor-core"
}

# The conf that the scripts put in place.
sh "$root/deploy/nginx/render.sh" >"$work/new.conf"

fail() {
  echo "FAIL $name: $*" >&2
  cat "$work/out.txt" >&2
  exit 1
}

# <exit code> <name> <script> [<argument>…], then the calls that change something, in order, on stdin.
expect() {
  local want="$1" got=0
  name="$2"
  shift 2
  bash "$root/deploy/ci/$1" "${@:2}" >"$work/out.txt" 2>&1 || got=$?
  [ "$got" -eq "$want" ] || fail "exit $got, wanted $want"
  grep -E '^(secret create|service (scale|rm)|run|stack deploy|exec proxy nginx -s)' "$work/state/calls" >"$work/changes.txt" || true
  diff - "$work/changes.txt" >"$work/diff.txt" || { cat "$work/diff.txt" >&2; fail 'other calls than expected (< wanted, > made)'; }
  echo "ok   $name (exit $got)"
}
says() { grep -qF -- "$1" "$work/out.txt" || fail "it does not say \"$1\""; }
in_place() { cmp -s "$PROXY_CONF" "$1" || fail "the proxy's conf is not $1"; }
before_in_place() { [ "$(cat "$PROXY_CONF")" = "$BEFORE" ] || fail 'the conf of the release before is not in place'; }
