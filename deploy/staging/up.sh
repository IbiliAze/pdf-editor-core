#!/usr/bin/env bash
# Boots a sealed staging copy of one image (docs/runbooks/staging.md): the image as the stack runs it, a Postgres of its
# own, Mailpit for its mail, nginx with the real pdf-editor.conf and a stand-in for the static files of 0.x, on Docker
# networks with no way out. In there pdf-editor.eightmile.co.uk is this copy's nginx, so the image and the conf run as
# they do on the server. The suites run in containers on the same network, and deploy/staging/down.sh removes everything.
#
# On a person's own machine it is published on 127.0.0.1 as well, for a browser and a suite there: the site through nginx
# on 5330 and Mailpit on 5331. A container on a sealed network can publish nothing, so that is done by one more, which
# passes on bytes to those two and has no way out either (door.mjs).
#
# Usage: up.sh <image> <run-dir>
#   <image>    the release's, from the registry, in CI; one built from the working tree by hand.
#   <run-dir>  a directory this script makes; it must not be there. It gets the copy's settings and certificate, and two
#              files for the suites: staging.env (names, no secrets) and secrets.env (addresses and passwords, mode 600).
# Env:   STAGING_ID       default CI_JOB_ID, or a random one
#        STAGING_PUBLISH  yes or no; default no where CI is set and yes elsewhere
#        STAGING_PORT, STAGING_MAIL_PORT                          where it is published (5330 and 5331)
#        STAGING_{APP,PG,NGINX,MAIL}_{CPUS,MEMORY}                caps
#        STAGING_MAX_AGE  how old a forgotten copy gets before it is swept (sweep.sh)
# Exits 2 for a bad argument, and 1 for a step that failed, naming it, with the last lines of the container that failed.
#
# Nothing here touches the server: no Swarm, no proxy, no shared database, no real mail. Every name has the copy's id and
# everything made has the label pdf-editor.staging=<id>, which is what down.sh and sweep.sh go by.
set -euo pipefail

[ $# -eq 2 ] || { echo "usage: up.sh <image> <run-dir>" >&2; exit 2; }
image="$1"
run_dir="$2"
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"

id="${STAGING_ID:-${CI_JOB_ID:-local-$(openssl rand -hex 4)}}"
[[ "$id" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] || { echo "STAGING_ID may have letters, digits, dot, dash and underscore only." >&2; exit 2; }
[ ! -e "$run_dir" ] || { echo "$run_dir is there already: give up.sh a new directory." >&2; exit 2; }
docker image inspect "$image" >/dev/null 2>&1 || { echo "There is no image $image on this machine: build or pull it first." >&2; exit 2; }
[ -z "$(docker ps -aq --filter "label=pdf-editor.staging=$id")" ] || { echo "A staging copy $id is there already: choose another STAGING_ID, or remove it with down.sh." >&2; exit 2; }

publish="${STAGING_PUBLISH:-$([ -n "${CI:-}" ] && echo no || echo yes)}"
port="${STAGING_PORT:-5330}"
mail_port="${STAGING_MAIL_PORT:-5331}"
site=pdf-editor.eightmile.co.uk
# The links in emails begin with it, and a write from a page anywhere else is refused. Published, the copy is a browser's
# on this machine; otherwise it goes by the real name.
if [ "$publish" = yes ]; then origin="https://localhost:$port"; else origin="https://$site"; fi

name="pdf-editor-staging-$id"
net="$name"
edge="$name-edge"
pg_image=postgres:17-alpine
nginx_image=nginx:1.27-alpine
mail_image=axllent/mailpit:v1.35.0
node_image=node:26.12.1-alpine
label=(--label "pdf-editor.staging=$id" --label "pdf-editor.staging.started=$(date +%s)")

bash "$here/sweep.sh"

# Secrets go to files in the run directory, and never onto a command line, where `ps` shows them, or into a log. The
# trace stays off whatever the caller had set.
set +x
umask 077
mkdir -p "$run_dir/ssl"
run_dir="$(cd "$run_dir" && pwd)"
touch "$run_dir/.pdf-editor-staging"

step() { echo "Staging copy $id: $*"; }
fail() {
  echo "Staging copy $id: $1 failed." >&2
  [ -z "${2:-}" ] || { echo "The last lines of $2:" >&2; docker logs --tail 40 "$2" >&2 || true; }
  echo "Remove what is there with: bash deploy/staging/down.sh $id $run_dir" >&2
  exit 1
}
random() { openssl rand -hex "$1"; }

# One certificate, of the copy's own making, for nginx and for Mailpit: the app sends its mail by STARTTLS and signs in, as
# it does on the server. `staging-copy` is nginx's other name, for a suite that will not call the site by its real one.
openssl req -x509 -nodes -newkey rsa:2048 -days 2 -subj "/CN=Eight Mile PDF staging copy" \
  -addext "subjectAltName=DNS:$site,DNS:staging-copy,DNS:mailpit,DNS:localhost,IP:127.0.0.1" \
  -keyout "$run_dir/ssl/key.pem" -out "$run_dir/ssl/cert.pem" 2>/dev/null
OLD_STATIC_UPSTREAM=old-static:8080 sh "$root/deploy/nginx/render.sh" >"$run_dir/pdf-editor.conf"

pg_password="$(random 16)"
smtp_password="$(random 16)"
printf '%s' "$pg_password" >"$run_dir/pg-password"
printf 'staging:%s\n' "$smtp_password" >"$run_dir/mail-users"
# Mounted where the stack mounts the real one. PORT and LOG_LEVEL are what the env file of 0.x says: the image has to
# listen on its own ports all the same, and to understand the old word for a level.
cat >"$run_dir/app.env" <<ENV
PORT=3000
LOG_LEVEL=info
APP_ORIGIN=$origin
DATABASE_URL=postgres://pdf_editor:$pg_password@postgres:5432/pdf_editor
SMTP_HOST=mailpit
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_USER=staging
SMTP_PASS=$smtp_password
MAIL_FROM=Eight Mile PDF <no-reply@example.com>
ENV

user=staging-user@example.com
user_password="$(random 12)"
cat >"$run_dir/secrets.env" <<ENV
STAGING_USER_EMAIL=$user
STAGING_USER_PASSWORD=$user_password
STAGING_OTHER_EMAIL=staging-other@example.com
STAGING_OTHER_PASSWORD=$(random 12)
STAGING_UNCONFIRMED_EMAIL=staging-unconfirmed@example.com
STAGING_UNCONFIRMED_PASSWORD=$(random 12)
QA_EMAIL=$user
QA_PASSWORD=$user_password
STAGING_DATABASE_URL=postgres://pdf_editor:$pg_password@postgres:5432/pdf_editor
ENV
# A mounted file belongs to whoever runs this, and the containers' users are others: so what they read is open to all, in
# a directory that only this user can enter. On the server the env file is the app's own, at mode 0400.
chmod 644 "$run_dir/pg-password" "$run_dir/mail-users" "$run_dir/app.env" "$run_dir/pdf-editor.conf" "$run_dir/ssl/"*.pem
chmod 755 "$run_dir/ssl"

step "$image"
docker network create --internal "${label[@]}" "$net" >/dev/null || fail 'Making its network'
# Sixteen addresses of one of Cloudflare's ranges. nginx believes what a caller says of the visitor only from there, so a
# suite that needs many visitors calls from this network, by the name staging-edge. Another copy, or the routing test, may
# hold some of them, so it takes the first sixteen that are free.
edge_made=""
for last in 240 224 208 192 176 160 144 128; do
  if docker network create --internal --subnet "131.0.75.$last/28" "${label[@]}" "$edge" >/dev/null 2>&1; then edge_made=yes; break; fi
done
[ -n "$edge_made" ] || fail 'Finding sixteen free addresses in 131.0.75.128/25'

# The data lives in memory and goes with the container.
docker run -d --name "$name-pg" --network "$net" --network-alias postgres "${label[@]}" \
  --cpus "${STAGING_PG_CPUS:-1}" --memory "${STAGING_PG_MEMORY:-512m}" --pids-limit 256 \
  --tmpfs /var/lib/postgresql/data:rw \
  -e POSTGRES_USER=pdf_editor -e POSTGRES_DB=pdf_editor -e POSTGRES_PASSWORD_FILE=/run/pg-password \
  -v "$run_dir/pg-password:/run/pg-password:ro" \
  "$pg_image" >/dev/null || fail 'Starting Postgres'

# Its API can make deliveries fail (chaos), which a suite may ask of it.
docker run -d --name "$name-mail" --network "$net" --network-alias mailpit "${label[@]}" \
  --cpus "${STAGING_MAIL_CPUS:-0.5}" --memory "${STAGING_MAIL_MEMORY:-256m}" --pids-limit 128 \
  -e MP_SMTP_AUTH_FILE=/run/mail/users -e MP_SMTP_REQUIRE_STARTTLS=true \
  -e MP_SMTP_TLS_CERT=/run/mail/cert.pem -e MP_SMTP_TLS_KEY=/run/mail/key.pem \
  -e MP_ENABLE_CHAOS=true -e MP_DISABLE_VERSION_CHECK=true \
  -v "$run_dir/mail-users:/run/mail/users:ro" -v "$run_dir/ssl/cert.pem:/run/mail/cert.pem:ro" -v "$run_dir/ssl/key.pem:/run/mail/key.pem:ro" \
  "$mail_image" >/dev/null || fail 'Starting Mailpit'

docker run -d --name "$name-old" --network "$net" --network-alias old-static "${label[@]}" \
  --cpus 0.5 --memory 128m --pids-limit 64 --user node --read-only --cap-drop ALL --security-opt no-new-privileges \
  -v "$here/old-static.mjs:/old-static.mjs:ro" "$node_image" node /old-static.mjs >/dev/null || fail "Starting the stand-in for 0.x's files"

ready=""
for _ in $(seq 1 60); do
  if docker exec "$name-pg" pg_isready -q -U pdf_editor -h 127.0.0.1 >/dev/null 2>&1; then ready=yes; break; fi
  sleep 1
done
[ -n "$ready" ] || fail 'Starting Postgres' "$name-pg"

# As deploy/docker/pdf-editor-core.yml runs it: the image's own command, the settings as a file, nothing writable but /tmp.
# NODE_EXTRA_CA_CERTS adds the copy's certificate to the ones Node believes, for Mailpit.
docker run -d --name "$name-app" --network "$net" --network-alias pdf-editor-core "${label[@]}" \
  --cpus "${STAGING_APP_CPUS:-2}" --memory "${STAGING_APP_MEMORY:-1g}" --pids-limit 512 \
  --read-only --tmpfs /tmp:size=64m --cap-drop ALL --security-opt no-new-privileges \
  -e NODE_EXTRA_CA_CERTS=/run/staging/cert.pem -v "$run_dir/ssl/cert.pem:/run/staging/cert.pem:ro" \
  -v "$run_dir/app.env:/app/configs/.env:ro" \
  "$image" >/dev/null || fail "Starting the app ($image)"

# The image's own healthcheck, asked now rather than every ten seconds.
ready=""
for _ in $(seq 1 90); do
  [ "$(docker inspect -f '{{.State.Running}}' "$name-app" 2>/dev/null)" = true ] || break
  if docker exec "$name-app" sh /app/deploy/docker-healthcheck.sh >/dev/null 2>&1; then ready=yes; break; fi
  sleep 1
done
[ -n "$ready" ] || fail 'Starting the app' "$name-app"

docker create --name "$name-nginx" --network "$net" --network-alias "$site" --network-alias staging-copy "${label[@]}" \
  --cpus "${STAGING_NGINX_CPUS:-1}" --memory "${STAGING_NGINX_MEMORY:-256m}" --pids-limit 128 \
  -v "$here/nginx.conf:/etc/nginx/nginx.conf:ro" \
  -v "$run_dir/pdf-editor.conf:/etc/nginx/conf.d/pdf-editor.conf:ro" \
  -v "$run_dir/ssl:/etc/nginx/ssl:ro" \
  "$nginx_image" >/dev/null || fail 'Making nginx'
docker network connect --alias staging-edge "$edge" "$name-nginx" || fail 'Putting nginx on its second network'
docker start "$name-nginx" >/dev/null || fail 'Starting nginx'

# The accounts, made as anybody makes them, and straight at the app, so that nginx's limits are whole for the suites.
docker run --rm --name "$name-fixtures" --network "$net" "${label[@]}" --memory 256m \
  --env-file "$run_dir/secrets.env" -v "$here/fixtures.mjs:/fixtures.mjs:ro" \
  "$node_image" node /fixtures.mjs || fail 'Making the example accounts' "$name-app"

if [ "$publish" = yes ]; then
  # On a network that can publish, and so has a way out. The way is taken from the container as soon as it runs: what
  # comes in by a published port comes from its own network, and needs none.
  docker network create "${label[@]}" "$name-door" >/dev/null || fail 'Making the network it is published on'
  docker create --name "$name-door" --network "$name-door" "${label[@]}" \
    --cpus 0.5 --memory 128m --pids-limit 64 --user node --read-only --cap-drop ALL --security-opt no-new-privileges \
    -p "127.0.0.1:$port:8443" -p "127.0.0.1:$mail_port:8025" \
    -v "$here/door.mjs:/door.mjs:ro" "$node_image" node /door.mjs 8443=staging-copy:443 8025=mailpit:8025 >/dev/null || fail 'Making the door'
  docker network connect "$net" "$name-door" || fail 'Putting the door on the sealed network'
  docker start "$name-door" >/dev/null || fail "Publishing it on 127.0.0.1:$port and :$mail_port (are they taken?)"
  docker run --rm --network "container:$name-door" "${label[@]}" --user 0 --cap-drop ALL --cap-add NET_ADMIN \
    "$node_image" ip route del default || fail "Taking the door's way out"
fi

cat >"$run_dir/staging.env" <<ENV
STAGING_ID=$id
STAGING_LABEL=pdf-editor.staging=$id
STAGING_IMAGE=$image
STAGING_ORIGIN=$origin
STAGING_URL=https://$site
STAGING_INSIDE_URL=https://staging-copy
STAGING_API_URL=http://pdf-editor-core:5000
STAGING_MAIL_URL=http://mailpit:8025
STAGING_NETWORK=$net
STAGING_EDGE_NETWORK=$edge
STAGING_EDGE_HOST=staging-edge
STAGING_APP=$name-app
STAGING_NGINX=$name-nginx
STAGING_PG=$name-pg
STAGING_MAIL=$name-mail
STAGING_CA=$run_dir/ssl/cert.pem
ENV
chmod 644 "$run_dir/staging.env"

# Through nginx, by name, believing the copy's certificate and no other: the way every suite takes.
ready=""
for _ in $(seq 1 30); do
  if docker run --rm --network "$net" "${label[@]}" -v "$run_dir/ssl/cert.pem:/cert.pem:ro" --entrypoint curl "$nginx_image" \
    -fsS --max-time 5 --cacert /cert.pem -o /dev/null "https://$site/api/health" 2>/dev/null; then ready=yes; break; fi
  sleep 1
done
[ -n "$ready" ] || fail 'Reaching the app through nginx' "$name-nginx"

step "up, with three accounts. Their passwords are in $run_dir/secrets.env."
if [ "$publish" = yes ]; then
  step "the site is at $origin (its certificate is $run_dir/ssl/cert.pem) and the emails are at http://127.0.0.1:$mail_port"
fi
step "check it with: bash deploy/staging/check.sh $run_dir"
step "remove it with: bash deploy/staging/down.sh $id $run_dir"
