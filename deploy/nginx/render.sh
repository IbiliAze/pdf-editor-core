#!/bin/sh
# Prints deploy/nginx/pdf-editor.conf with the server's own name in it, for whoever puts the conf in place: the deploy,
# the staging copy and the test. The name is a CI variable, because this repository is public
# (docs/adrs/0006-core-is-public-and-what-would-help-an-attacker-is-kept-elsewhere.md).
#
# Usage: render.sh > <conf>
# Env:   OLD_STATIC_UPSTREAM  <name>:<port> of the service that has 0.x's /assets/ and /fonts/
set -eu

: "${OLD_STATIC_UPSTREAM:?is not set: the name and port of the service with the static files of 0.x (docs/runbooks/release.md)}"

# It goes into a conf that every site on the proxy shares, so it is a name and a port and nothing else.
printf '%s\n' "$OLD_STATIC_UPSTREAM" | grep -qxE '[A-Za-z0-9][A-Za-z0-9._-]*:[0-9]{1,5}' || {
  echo "OLD_STATIC_UPSTREAM is not <name>:<port>." >&2
  exit 1
}

sed "s/@OLD_STATIC_UPSTREAM@/$OLD_STATIC_UPSTREAM/" "$(dirname "$0")/pdf-editor.conf"
