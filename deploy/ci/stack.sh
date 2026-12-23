#!/usr/bin/env bash
# Puts one version of the image on its Swarm stack and waits until it runs. The deploy job runs it on the server, after
# pulling the image from the registry and logging in to it. stack.test.sh runs it against a stand-in for Docker.
#
# The proxy's conf follows only when the proxy has been switched to this version already. Before that, on the first
# release, people are still sent to 0.x and the new service has no account in it: deploy/ci/move-accounts.sh brings the
# accounts and then switches (docs/runbooks/first-deploy.md).
#
# Usage: stack.sh
# Env:   IMAGE (in the registry, tagged with the release's tag, and on this host already), CI_COMMIT_TAG, CI_JOB_ID,
#        MOVE_RELEASE (the tag of the release that takes over from 0.x),
#        PROD_ENV (the env file: its contents, or the path GitLab writes them to when the variable's type is File), and
#        the settings of the host (docs/runbooks/release.md)
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=deploy/ci/nginx-conf.sh
. "$here/nginx-conf.sh"

# The second lock on the door. The pipeline's rules start this for a release's tag and for nothing else.
[[ "${CI_COMMIT_TAG:-}" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Only a release's tag (v1.2.3) is deployed, and this is not one: nothing was changed." >&2; exit 1; }
need IMAGE CI_JOB_ID PROD_ENV STACK_NAME PROXY_NETWORK DB_NETWORK PROXY_CONF PROXY_CONTAINER PROXY_LOCK OLD_STATIC_UPSTREAM MOVE_RELEASE
[ "${IMAGE##*:}" = "$CI_COMMIT_TAG" ] || { echo "IMAGE is not the image of $CI_COMMIT_TAG: nothing was changed." >&2; exit 1; }

# While the proxy leads to 0.x, a release is of use only if its own pipeline can move the accounts afterwards.
is_switched || [ "$MOVE_RELEASE" = "$CI_COMMIT_TAG" ] || {
  echo "The proxy still leads to 0.x, and only the pipeline of $MOVE_RELEASE has the job that moves the accounts: nothing was changed. Set the CI variable MOVE_RELEASE to $CI_COMMIT_TAG and run a new pipeline for this tag (docs/runbooks/first-deploy.md)." >&2
  exit 1
}

env_file() {
  if [ -f "$PROD_ENV" ]; then cat "$PROD_ENV"; else printf '%s\n' "$PROD_ENV"; fi
}

# The new version is asked about its settings before anything changes here (deploy/check-settings.cjs says why).
env_file | docker run --rm -i --network none --entrypoint node "$IMAGE" deploy/check-settings.cjs || {
  echo "PROD_ENV is not what this version needs: nothing was changed. Correct the variable and run this job again (docs/runbooks/release.md)." >&2
  exit 1
}

# And the proxy about the new conf: a release it would refuse at the end does not begin.
conf=$(mktemp)
trap 'rm -f "$conf"' EXIT
sh "$here/../nginx/render.sh" >"$conf"
bash "$here/nginx-conf.sh" --check "$conf"

# The whole env file goes from the variable straight into a Swarm secret, never into the checkout or an image. Secrets
# cannot change, so each deploy makes its own, named by the job: a retried job makes a new one too, and the changed
# reference redeploys the service even when the image is the same.
export ENV_SECRET="pdf-editor-core-env-$CI_JOB_ID"
# wait-for-stack.sh tells this deploy's update from a rollback by the secret, and from the last deploy's by the time.
DEPLOY_STARTED_AT=$(($(date +%s) - 1))
export DEPLOY_STARTED_AT
env_file | docker secret create --label pdf-editor.env=true "$ENV_SECRET" - >/dev/null

# --resolve-image never: the stack runs the image as the deploy job pulled it, by its tag. --with-registry-auth hands
# Swarm the job's login, for a task that starts before this host has the image (the token stops working after the job).
docker stack deploy --with-registry-auth --resolve-image never -c "$here/../docker/pdf-editor-core.yml" "$STACK_NAME"
bash "$here/wait-for-stack.sh" "${STACK_NAME}_pdf-editor-core" "$CI_COMMIT_TAG"

if is_switched; then
  bash "$here/nginx-conf.sh" "$conf"
  echo "$CI_COMMIT_TAG is live."
else
  echo "$CI_COMMIT_TAG runs, and nobody is sent to it: the proxy still leads to 0.x. accounts:move is next (docs/runbooks/first-deploy.md)."
fi

# Drop the older env secrets, keeping this deploy's and the one before it, which Swarm needs to roll back to. One a
# service still uses refuses removal and goes on a later run.
docker secret ls -q --filter label=pdf-editor.env |
  xargs -r docker secret inspect --format '{{.CreatedAt.Unix}} {{.Spec.Name}}' |
  sort -rn | tail -n +3 | cut -d' ' -f2 | xargs -r docker secret rm >/dev/null || true
