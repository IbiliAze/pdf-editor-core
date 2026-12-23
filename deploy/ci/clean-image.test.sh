#!/bin/sh
# Pins deploy/assert-clean-image.sh on made-up trees: what an image may hold passes, and each thing it may not is found.
# Run by test:deploy, in the image's own shell and not as root:
#
#   sh deploy/ci/clean-image.test.sh
set -eu

script="$(cd "$(dirname "$0")/.." && pwd)/assert-clean-image.sh"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

clean() {
  rm -rf "$work/app"
  mkdir -p "$work/app/configs" "$work/app/apps/api/dist" "$work/app/node_modules/zod/src"
  touch "$work/app/apps/api/dist/main.js" "$work/app/node_modules/zod/src/index.ts" "$work/app/node_modules/zod/.env"
}

clean
sh "$script" "$work/app" >/dev/null || { echo 'FAIL what an image may hold is refused' >&2; exit 1; }
echo 'ok   what an image may hold passes'

refuses() { # <a file or folder that must not be there>
  clean
  mkdir -p "$(dirname "$work/app/$1")"
  touch "$work/app/$1"
  if sh "$script" "$work/app" >"$work/out" 2>&1; then echo "FAIL $1 passes" >&2; exit 1; fi
  grep -q "$1" "$work/out" || { echo "FAIL $1 is refused and not named" >&2; exit 1; }
  echo "ok   $1 is refused"
}
refuses configs/.env
refuses client/apps/client/.env.production
refuses apps/api/production.env
refuses .data
refuses apps/api/src/main.ts
refuses site/apps/site/app/page.tsx
refuses apps/api/dist/main.js.map
refuses node_modules/typescript
refuses node_modules/.pnpm/vitest@5.0.0/node_modules/vitest

clean
rmdir "$work/app/configs"
if sh "$script" "$work/app" >/dev/null 2>&1; then echo 'FAIL an image with nowhere to mount the settings passes' >&2; exit 1; fi
echo 'ok   an image with nowhere to mount the settings is refused'
