#!/bin/sh
# Tests deploy/docker-healthcheck.sh with the image's own shell and wget, against three small servers in place of the real
# ones. Run by test:deploy:
#
#   docker run --rm --network none -v "$PWD/deploy:/deploy:ro" node:26.12.1-alpine sh /deploy/ci/docker-healthcheck.test.sh
set -u

script="$(cd "$(dirname "$0")/.." && pwd)/docker-healthcheck.sh"
servers="$(mktemp)"
trap 'kill "$pid" 2>/dev/null; rm -f "$servers"' EXIT
# Each answers with the status the case gives it, or takes the request and never answers when that is 0.
cat >"$servers" <<'NODE'
const [api, client, site] = process.argv.slice(2).map(Number);
const serve = (port, path, status) =>
  require('node:http')
    .createServer((request, response) => {
      if (status) response.writeHead(request.url === path ? status : 404).end('{}');
    })
    .listen(port, '127.0.0.1');
serve(5000, '/api/health', api);
serve(5001, '/app', client);
serve(5002, '/robots.txt', site);
NODE

failures=0
pid=
check() { # <healthy|ill> <what> <the API's status> <the editor's> <the site's>
  node - "$3" "$4" "$5" <"$servers" &
  pid=$!
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    nc -z 127.0.0.1 5002 2>/dev/null && break
    sleep 0.3
  done
  if timeout 15 sh "$script" 2>/dev/null; then got=healthy; else got=ill; fi
  kill "$pid"
  wait "$pid" 2>/dev/null
  if [ "$got" = "$1" ]; then
    echo "ok    $2: $got"
  else
    echo "FAIL  $2: $got, wanted $1"
    failures=$((failures + 1))
  fi
}
check healthy 'all three answer' 200 200 200
check healthy 'the database is away, and the API says so' 503 200 200
check ill 'the API fails' 500 200 200
check ill 'the API takes a request and never answers' 0 200 200
check ill 'the editor fails' 200 500 200
check ill 'the site fails' 200 200 500
[ "$failures" -eq 0 ]
