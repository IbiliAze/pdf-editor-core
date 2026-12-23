#!/usr/bin/env bash
# Runs deploy/nginx/pdf-editor.conf for real and checks that it sends each path to the right server, believes nobody's
# word about their address but Cloudflare's, keeps the tokens of emails out of its logs, and answers for a server that is
# away. Run by test:nginx.
#
# On a Docker network of its own: nginx with the staging copy's nginx.conf around the rendered conf, and in place of the
# image and of 0.x's static service one Node container (stub.mjs). routing-check.mjs then sends its requests, one phase at
# a time, each from a container of its own, because the limits count by address. Nothing is published on the host, and
# everything made is removed, whatever happens.
#
# Usage: routing.sh [nginx image]   (default nginx:1.27-alpine, the staging copy's)
# Exits 0 when every check passed.
set -euo pipefail

nginx_image="${1:-nginx:1.27-alpine}"
node_image="node:26.12.1-alpine"

here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../.." && pwd)"

id="pdf-editor-nginx-test-$(openssl rand -hex 4)"
label=(--label "pdf-editor.nginx-test=$id")
work="$(mktemp -d)"

# shellcheck disable=SC2329 # the trap below calls it
cleanup() {
  docker ps -aq --filter "label=pdf-editor.nginx-test=$id" | xargs docker rm -f >/dev/null 2>&1 || true
  docker network rm "$id" "$id-cloudflare" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

mkdir -p "$work/ssl"
openssl req -x509 -nodes -newkey rsa:2048 -days 1 -subj "/CN=pdf-editor.eightmile.co.uk" \
  -addext "subjectAltName=DNS:pdf-editor.eightmile.co.uk" \
  -keyout "$work/ssl/key.pem" -out "$work/ssl/cert.pem" 2>/dev/null
OLD_STATIC_UPSTREAM=old-static.example:8080 sh "$root/deploy/nginx/render.sh" >"$work/pdf-editor.conf"
chmod 755 "$work" "$work/ssl"
chmod 644 "$work/ssl/"*.pem "$work/pdf-editor.conf"

names=(--network-alias pdf-editor.eightmile.co.uk)
docker network create --internal "${label[@]}" "$id" >/dev/null
# Sixteen addresses out of one of Cloudflare's ranges, so that a request can come from there. Nothing leaves the network.
# Another run on this host may hold some of them, so it takes the first sixteen that are free.
slice=""
for last in 240 224 208 192 176 160 144 128; do
  if docker network create --internal --subnet "131.0.75.$last/28" "${label[@]}" "$id-cloudflare" >/dev/null 2>&1; then
    slice="131.0.75.$last/28"
    break
  fi
done
[ -n "$slice" ] || { echo "Docker gave none of the addresses this test needs, in 131.0.75.128/25." >&2; exit 1; }

docker run -d --name "$id-stub" --network "$id" --network-alias pdf-editor-core --network-alias old-static.example "${label[@]}" \
  -v "$here/stub.mjs:/stub.mjs:ro" "$node_image" node /stub.mjs >/dev/null
docker create --name "$id-nginx" --network "$id" "${names[@]}" "${label[@]}" \
  -v "$root/deploy/staging/nginx.conf:/etc/nginx/nginx.conf:ro" \
  -v "$work/pdf-editor.conf:/etc/nginx/conf.d/pdf-editor.conf:ro" \
  -v "$work/ssl:/etc/nginx/ssl:ro" \
  "$nginx_image" >/dev/null
docker network connect "${names[@]/#--network-alias/--alias}" "$id-cloudflare" "$id-nginx"
docker start "$id-nginx" >/dev/null

check() { # <phase> [<network>]
  docker run --rm --name "$id-$1" --network "${2:-$id}" "${label[@]}" \
    -e NODE_EXTRA_CA_CERTS=/cert.pem -e VERBOSE="${VERBOSE:-}" \
    -v "$here/routing-check.mjs:/routing-check.mjs:ro" -v "$work/ssl/cert.pem:/cert.pem:ro" \
    -v "$root/packages/contracts/src/routes.ts:/routes.ts:ro" \
    "$node_image" node /routing-check.mjs "$1"
}

up=""
for _ in $(seq 1 30); do
  if docker run --rm --network "$id" "${label[@]}" --entrypoint curl "$nginx_image" -fsk --max-time 2 -o /dev/null https://pdf-editor.eightmile.co.uk/api/health 2>/dev/null; then up=yes; break; fi
  sleep 1
done
[ -n "$up" ] || { echo "nginx ($nginx_image) did not answer." >&2; docker logs --tail 40 "$id-nginx" >&2; exit 1; }

echo "routing.sh: $nginx_image"
# Two phases wait for a late answer; the others run beside them, from addresses of their own.
pids=()
for phase in routes passwords floods tokens; do
  check "$phase" &
  pids+=($!)
done
check cloudflare "$id-cloudflare" &
pids+=($!)
status=0
for pid in "${pids[@]}"; do wait "$pid" || status=1; done

docker run --rm --network "$id" "${label[@]}" --entrypoint curl "$nginx_image" -fs --max-time 5 -o /dev/null http://pdf-editor-core:5099/
# The last phase may be given the address of one that used up its allowance, which is back after five seconds.
sleep 6
check away || status=1

# Neither log may hold a token, whatever went wrong: it opens an account. Read from a file, because `grep -q` hangs up on
# the first line it finds, which would fail the pipe.
docker logs "$id-nginx" >"$work/nginx.log" 2>&1
if grep 'token-under-test' "$work/nginx.log" >&2; then
  echo 'FAIL  a log quotes the token of an email'
  status=1
fi
# And the access log is there, or the search above has looked at nothing.
grep -q '"GET /app/verify HTTP/2.0" 200 ' "$work/nginx.log" || { echo 'FAIL  the access log does not have the opening of a link'; status=1; }

exit "$status"
