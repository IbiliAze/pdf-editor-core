#!/bin/sh
# Static analysis. Semgrep reads the source of every app and package, the scripts and the Dockerfile with the rule packs
# below, and exits 1 on any finding, which stops a release: `test:sast` runs this script. `pnpm security:sast` runs the same
# scan on a laptop.
#
#   sh scripts/sast.sh
#
# The image is pinned by digest; change the tag and the digest together. It is the tag's own digest (the index, which has
# amd64 and arm64), because a runner and a laptop may differ. The rule packs come from Semgrep's registry on every run, so
# a new rule can turn a release red with no change here, as a new advisory does `test:audit`. `--metrics=off` sends nothing
# about the scan to Semgrep.
#
# What git ignores is not read, and neither is what a tool generated. A finding that does not apply is accepted at its line
# with `// nosemgrep: <rule-id> -- <why it does not apply>`.
set -eu
cd "$(dirname "$0")/.."

mkdir -p reports/sast
docker run --rm \
  -v "$PWD":/src -w /src \
  -u "$(id -u):$(id -g)" -e HOME=/tmp \
  --memory 2g --cpus 2 \
  semgrep/semgrep:1.180.0@sha256:529ee8a277ec8adc5b534d7c74eea0a47e9de21d62852b6ba7ac6ba9566845c3 \
  semgrep scan --metrics=off --error --disable-version-check \
    --config p/typescript --config p/javascript --config p/nodejs \
    --config p/react --config p/nextjs --config p/jwt \
    --config p/secrets --config p/dockerfile \
    --exclude 'apps/api/src/db/migrations' --exclude 'public' \
    --junit-xml-output=reports/sast/junit.xml \
    --gitlab-sast-output=reports/sast/gl-sast-report.json \
    apps packages scripts deploy Dockerfile
