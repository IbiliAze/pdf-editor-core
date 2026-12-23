#!/bin/sh
# The container healthcheck (the Dockerfile's HEALTHCHECK): whether all three processes answer. Swarm kills a container that
# fails it, so it asks for nothing that another container could not do better. That the database is away is no such thing:
# the pages and the editor work without it, and the API says so itself, with a 503 of /api/health, which counts as an answer
# here. A deploy's new task has reached the database before any of the three started, because it migrates first.

# wget itself takes a 503 for a failure, so what it was told is read (-S prints it).
case "$(wget -S -q -T 4 -O /dev/null "http://127.0.0.1:${PORT:-5000}/api/health" 2>&1)" in
  *"HTTP/1."?" 200"* | *"HTTP/1."?" 503"*) ;;
  *) exit 1 ;;
esac
wget -q -T 4 --spider "http://127.0.0.1:${CLIENT_PORT:-5001}/app" || exit 1
wget -q -T 4 --spider "http://127.0.0.1:${SITE_PORT:-5002}/robots.txt" || exit 1
