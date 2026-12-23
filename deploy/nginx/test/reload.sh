#!/usr/bin/env bash
# Puts a conf into a real nginx with deploy/ci/nginx-conf.sh, and looks whether it knows the conf that nginx has taken up
# from the one it has not. `nginx -s reload` is content either way: a zone whose key another site has changed passes
# `nginx -t`, and only the running nginx refuses it, in its log. Run by test:nginx, after routing.sh.
#
# Usage: reload.sh [nginx image]   (default nginx:1.27-alpine, the staging copy's)
# Exits 0 when every check passed. The one container it makes is removed, whatever happens.
# shellcheck disable=SC2016 # the names with a $ are nginx's
set -euo pipefail

nginx_image="${1:-nginx:1.27-alpine}"
root="$(cd "$(dirname "$0")/../../.." && pwd)"
name="pdf-editor-nginx-reload-$(openssl rand -hex 4)"
work="$(mktemp -d)"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true; rm -rf "$work"' EXIT

# The script asks for root and for a lock, which are the server's business.
mkdir "$work/bin" "$work/conf.d"
printf '#!/bin/sh\nexec "$@"\n' >"$work/bin/sudo"
printf '#!/bin/sh\n' >"$work/bin/flock"
chmod +x "$work/bin/"*
export PATH="$work/bin:$PATH" PROXY_CONTAINER="$name" PROXY_CONF="$work/conf.d/ours.conf" PROXY_LOCK="$work/lock"

# <what it answers>: a conf of this site.
site() { printf 'server { listen 8080; location / { return 200 "%s"; } }\n' "$1" >"$work/$1.conf"; }
# <key>: another site's zone.
neighbour() { printf 'limit_req_zone %s zone=neighbour:1m rate=1r/s;\n' "$1" >"$work/conf.d/neighbour.conf"; }
fail() {
  echo "FAIL $*" >&2
  [ ! -f "$work/out.txt" ] || cat "$work/out.txt" >&2
  exit 1
}
answers() { [ "$(docker exec "$name" wget -q -O - http://127.0.0.1:8080/)" = "$1" ] || fail "nginx does not answer with $1"; }
install() { bash "$root/deploy/ci/nginx-conf.sh" "$1" >"$work/out.txt" 2>&1; }

site first
site second
neighbour '$binary_remote_addr'
cp "$work/first.conf" "$PROXY_CONF"
chmod -R a+rX "$work"
docker run -d --name "$name" --network none -v "$work/conf.d:/etc/nginx/conf.d:ro" "$nginx_image" >/dev/null
for _ in $(seq 1 50); do
  docker exec "$name" wget -q -O /dev/null http://127.0.0.1:8080/ 2>/dev/null && break
  sleep 0.2
done
answers first

install "$work/second.conf" || fail 'a good conf was refused'
answers second
echo 'ok   a conf that nginx takes up is in place'

neighbour '$uri'
if install "$work/first.conf"; then fail 'it says that nginx uses a conf which it refused'; fi
grep -q 'did not take the new conf up' "$work/out.txt" || fail 'it does not say what happened'
cmp -s "$PROXY_CONF" "$work/second.conf" || fail 'the conf before was not put back'
answers second
echo 'ok   a conf that only the running nginx refuses is found out, and the one before is put back'

neighbour '$binary_remote_addr'
install "$work/first.conf" || fail 'a good conf was refused after a bad one'
answers first
echo 'ok   and the next good one goes in'
