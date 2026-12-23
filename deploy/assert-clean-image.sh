#!/bin/sh
# The last step of the image's build, and run once more by build:image before it pushes the image:
#
#   docker run --rm --entrypoint sh <image> /app/deploy/assert-clean-image.sh
#
# What is in the image is kept in the registry. It fails when /app holds an env file, a document, our source, or a tool
# that only a build needs, and when the image would run as root.
#
# The env file reaches the container only at run time, as the deploy's Swarm secret mounted at /app/configs/.env, so
# /app/configs must be empty here. No other env file may sit under /app: Next copies an app's `.env*` into its standalone
# output. `.data` is where a laptop keeps recordings.
set -eu

# Where to look. Only this script's own test names another place.
app="${1:-/app}"
status=0
fail() {
  echo "assert-clean-image: $*" >&2
  status=1
}
# <what they are>, then find's own arguments, outside node_modules.
none() {
  what=$1
  shift
  found="$(find "$app" -name node_modules -prune -o \( "$@" \) -print | head -n 5)"
  [ -z "$found" ] || fail "$what: $(echo "$found" | tr '\n' ' ')"
}

if [ -d "$app/configs" ]; then
  held="$(find "$app/configs" -mindepth 1 | tr '\n' ' ')"
  [ -z "$held" ] || fail "$app/configs must be empty, and holds: $held"
else
  fail "$app/configs is missing; the stack mounts the env file there"
fi
none 'files with settings in them' -name '.env' -o -name '.env.*' -o -name '*.env'
none 'what a laptop keeps for itself' -name '.data'
none 'source, which the image has no use for' -name '*.ts' -o -name '*.tsx' -o -name '*.module.css' -o -name '*.map' -o -name '*.tsbuildinfo'

for tool in typescript vitest tsx esbuild drizzle-kit jsdom '@nestjs/testing' '@vitejs/plugin-react' '@next/swc-*'; do
  # A package is a folder of that name in some node_modules, or in pnpm's store.
  found="$(find "$app" -path "*/node_modules/$tool" | head -n 1)"
  [ -z "$found" ] || fail "a tool that only a build needs: $found"
done

[ "$(id -u)" != 0 ] || fail 'the image runs as root'

[ "$status" -ne 0 ] || echo "assert-clean-image: no settings, no source, no build tools, and not root"
exit "$status"
