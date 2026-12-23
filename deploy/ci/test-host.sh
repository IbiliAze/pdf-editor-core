#!/usr/bin/env bash
# A server to try the deploy scripts on: stand-ins for `docker`, `sudo`, `flock` and the clock, with one proxy, 0.x's two
# services and, when a case says so, the new one. stack.test.sh and move-accounts.test.sh source it. Every name in it is
# made up, because the server's own are not in this repository.
#
# What `docker` is asked goes to $work/state/calls. A case makes a step fail by touching a file in $work/state.
# shellcheck disable=SC2034 # read by whoever sources this
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir "$work/bin"

# The services are files that hold how many replicas each has. `healthy` files make a container healthy.
cat >"$work/bin/docker" <<'FAKE'
#!/usr/bin/env bash
state="$FAKE/state"
printf '%s\n' "$*" >>"$state/calls"
replicas() { cat "$state/services/$1" 2>/dev/null || echo 0; }
case "$1 $2" in
  "ps -q")
    case "$*" in
      *name=shared-proxy) [ -e "$state/no-proxy" ] || echo proxy ;;
      *service.name=*)
        all="$*"
        service="${all##*service.name=}"
        service="${service%% *}"
        [ "$(replicas "$service")" != 0 ] || [ -e "$state/will-not-stop" ] || exit 0
        case "$*" in *health=healthy*) [ ! -e "$state/unhealthy-$service" ] || exit 0 ;; esac
        echo "task-of-$service"
        ;;
    esac
    ;;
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
        [ ! -e "$state/cancelled-late" ] || kill -TERM "$PPID" "$(ps -o ppid= -p "$PPID" | tr -d ' ')"
        ;;
      *'nginx: worker process'*) [ -e "$state/no-workers" ] || cat "$state/worker" ;;
    esac
    ;;
  "exec task-of-new_pdf-editor-core")
    case "$*" in
      *wget*) [ ! -e "$state/no-old-files" ] ;;
      *mail-check*) [ ! -e "$state/mail-refused" ] || { echo 'The mail server does not take it (EAUTH 535).' >&2; exit 1; } ;;
      *--rehearse) [ ! -e "$state/rehearsal-fails" ] || { echo 'Two accounts share an address.' >&2; exit 1; } ;;
      *accounts-import*)
        # Somebody cancels the job while the accounts are being copied.
        if [ -e "$state/cancelled" ]; then kill -TERM "$PPID"; exit 0; fi
        [ ! -e "$state/import-fails" ] || { echo 'The MySQL server went away.' >&2; exit 1; }
        ;;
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
  "service scale")
    for pair in "${@:4}"; do echo "${pair#*=}" >"$state/services/${pair%=*}"; done
    [ ! -e "$state/old-comes-back-ill" ] || touch "$state/unhealthy-old_api"
    ;;
  "inspect --type") echo "$ENV_SECRET" ;;
  "inspect --format") if [ -e "$state/another-version" ]; then echo registry.example/pdf-editor-core:v0.9.0; else echo "$IMAGE"; fi ;;
  "service ps") [ "$4" != -q ] || { echo task; exit 0; }; if [ -e "$state/never-runs" ]; then echo "$IMAGE Starting"; else echo "$IMAGE Running"; fi ;;
  "stack deploy") echo 1 >"$state/services/new_pdf-editor-core" ;;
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
export IMAGE=registry.example/pdf-editor-core:v1.0.0 CI_COMMIT_TAG=v1.0.0 CI_JOB_ID=200 MOVE_RELEASE=v1.0.0
export STACK_NAME=new STACK_DIR="$work/stack" PROXY_NETWORK=proxy-net DB_NETWORK=db-net PROXY_CONTAINER=shared-proxy \
  PROXY_CONF="$work/proxy/ours.conf" PROXY_LOCK="$work/lock" OLD_STATIC_UPSTREAM=old-web:80 OLD_API_SERVICE=old_api
# A release's pipeline hands every job the real one, and no test is to read it.
unset PROD_ENV

OLD_CONF='# the conf of 0.x'

# <service>…: a server with these services, one replica each, and 0.x's conf in the proxy.
host() {
  rm -rf "$work/state" "$work/proxy" "$work/stack"
  mkdir -p "$work/state/services" "$work/proxy"
  echo 1000000 >"$work/state/clock"
  echo 100 >"$work/state/worker"
  : >"$work/state/calls"
  echo "$OLD_CONF" >"$PROXY_CONF"
  local service
  for service in "$@"; do echo 1 >"$work/state/services/$service"; done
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
  grep -E '^(secret create|service (scale|rm)|run|stack deploy|exec proxy nginx -s|exec [^ ]+ node)' "$work/state/calls" >"$work/changes.txt" || true
  diff - "$work/changes.txt" >"$work/diff.txt" || { cat "$work/diff.txt" >&2; fail 'other calls than expected (< wanted, > made)'; }
  echo "ok   $name (exit $got)"
}
says() { grep -qF -- "$1" "$work/out.txt" || fail "it does not say \"$1\""; }
in_place() { cmp -s "$PROXY_CONF" "$1" || fail "the proxy's conf is not $1"; }
old_in_place() { [ "$(cat "$PROXY_CONF")" = "$OLD_CONF" ] || fail "0.x's conf is not in place"; }
