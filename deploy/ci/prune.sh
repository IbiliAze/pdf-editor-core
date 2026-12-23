#!/usr/bin/env bash
# Removes every image of this project from this host but the one it is told of. On the server that is the one the service
# runs, so the host keeps no images of its own: the registry keeps the newest, and an earlier release comes back by
# re-running its build:image, then its deploy job. On a runner it clears the images of earlier releases. An image that a
# container uses, a stopped one too, refuses removal and goes on a later run: that is how the pipeline keeps the image of
# a job that is at work (.hold-image in .gitlab-ci.yml).
#
# Images are found by their label, so 0.x's, which has none, is left alone: it is the way back.
#
# Usage: prune.sh
# Env:   IMAGE
set -euo pipefail

: "${IMAGE:?is not set}"

keep="$(docker image inspect --format '{{.Id}}' "$IMAGE")"

docker images --no-trunc --filter label=pdf-editor.image=true --format '{{.ID}} {{.Repository}}:{{.Tag}}' | sort -u |
  while read -r id ref; do
    [ "$id" = "$keep" ] && continue
    # An untagged image has no name to remove by: use its id.
    case "$ref" in *'<none>'*) ref="$id" ;; esac
    docker rmi "$ref" >/dev/null 2>&1 || echo "$ref is still in use; a later run removes it."
  done
