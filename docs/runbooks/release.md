# Release a version
Hub: [docs/README.md](../README.md)

**Use this when:** what is on `main` should reach people, or a pipeline says that a CI variable is missing.
**You need:** the right to push a tag to the GitLab project, and to see its pipelines. To set a variable, its maintainer.
**Related:** [first-deploy](first-deploy.md) for the way back to 0.x; [rollback](rollback.md); [staging](staging.md); [ADR-0006](../adrs/0006-core-is-public-and-what-would-help-an-attacker-is-kept-elsewhere.md) on why no value is written here.

## How it works (30-second version)

| What you push | What runs |
|---|---|
| a branch, `main` too | the checks: types, tests, coverage, nginx, advisories, Semgrep, shellcheck. Nothing is built or deployed |
| a tag `v1.2.3` | the same checks, then the image, the sealed copy with the three suites, the deploy, and a look at the live site |
| any other tag, a merge request | nothing. A merge request shows the pipeline of its branch |

```
settings → test:* → build:image → test:staging, qa:staging, dast:staging, load:staging → deploy:production → qa:e2e
```

The image is built once, from the tag, and is the same one that is tested and deployed. The deploy is `deploy/ci/stack.sh`: it asks the new image whether `PROD_ENV` is what it needs, and the proxy whether it takes the new conf, before it changes anything. Swarm then starts the new container beside the old one, which stops once the new one is healthy. If the new one does not stay up for a minute, Swarm puts the old one back and the job fails.

The database is migrated by the container as it starts (`deploy/docker-entrypoint.sh`). There is no step for it, and none is undone.

## Steps

1. Give every `package.json` and `apps/api/src/version.ts` the new version, and date its entry in `CHANGELOG.rst`: `1.2.3 (2027-01-31)`. Write what people will notice at the top of `apps/site/src/content/releases.ts`, which is the public changelog. `test:release` stops a tag for which one of them is missing. Then run `pnpm contracts:openapi`: `docs/openapi.json` carries the version too, and `test:packages` fails without it.

2. See that the branch's pipeline is green, and merge it.

3. **A person runs this.** Tag what is on `main`, and push the tag:

   ```bash
   git switch main && git pull
   git tag -a v1.2.3 -m "1.2.3"
   git push origin v1.2.3
   ```

   The pipeline is called "Release v1.2.3". Nobody has to press anything.

   `origin` pushes to GitHub as well, where anybody reads it at once, and a release takes the better part of an hour to go live. **When it repairs a weakness, or a fault that the changelog tells people about, push to GitLab alone** and give GitHub the same once `deploy:production` is through:

   ```bash
   git push "$(git remote get-url origin)" v1.2.3     # GitLab: the address that origin fetches from
   git push origin main v1.2.3                        # afterwards, both
   ```

4. Read `load:staging` and `qa:a11y:staging` even when the pipeline goes on. They report and do not stop a release.

## Verify

- `deploy:production` ends with `v1.2.3 is live.`
- `https://pdf-editor.eightmile.co.uk/api/health` says `"version":"1.2.3"`. `qa:e2e` waits for that before it begins.
- `qa:e2e` is green. It tests the live site by reading only. When it is red the release is live all the same: look, and [go back](rollback.md) if people are affected.

## What Cloudflare has to be told

One cache rule in the zone, and it is not in this repository: for this host's files with the endings `js css png jpg svg ico webp ttf woff woff2 gz` outside `/api/`, **Browser TTL: respect origin**. Without it Cloudflare tells browsers to keep each of them for four hours, whatever nginx says, a file that is not there among them. Leave the endings in: a rule for the whole host makes pages eligible for Cloudflare's cache as well. `EdgeTest` in the QA suite notices when the rule is gone, and `cf-cache-status: DYNAMIC` on `/app` says that pages are left alone.

## What the registry keeps

One tag for each image: the newest. GitLab removes the others once a day, by the cleanup policy of this project (Settings > Packages and registries > Container registry): enabled, every day, keep the most recent **1** tag per image name, remove the tags matching `.*`, with no minimum age and no tag that is always kept. Until that day's run an earlier image may still be there, so do not count on it either way: `build:image` makes it again. It is a setting of GitLab and not of this repository, so nothing here notices when it changes. To read it:

```bash
glab api projects/:id | jq .container_expiration_policy     # "enabled": true, "keep_n": 1, "name_regex": ".*"
```

The three suites push no image and need no policy.

## The CI variables

Settings > CI/CD > Variables, in this project; the runners' tags in its group, because the three suites use them too. `deploy/ci/settings.sh` has the same list: the first job of every pipeline fails with the names of the runner tags that are missing, and `test:release` with the names of all the rest, before anything is built. Their values are in the project's private notes and never in this repository.

**Protect none of these six**, because a branch's checks need them too. Each is the tag of a GitLab runner, all of them shell runners with Docker:

| Variable | Which runner |
|---|---|
| `BUILD_RUNNER_TAG` | One machine of the server's kind (amd64), the strongest. It runs the API's tests, builds the image and keeps the build cache, and runs the load tests, whose numbers are only worth comparing from one machine. |
| `POOL_RUNNER_TAG` | A tag that several machines of that kind share. It takes the web builds, the nginx test and the browser's tests. |
| `PI_RUNNER_TAG` | A tag of small machines, of any kind. It takes the light jobs. |
| `SAST_RUNNER_TAG` | The machine that runs Semgrep. Best not the one that builds. |
| `DAST_RUNNER_TAG` | The machine that runs the attacks on the sealed copy. The same advice. |
| `DEPLOY_RUNNER_TAG` | The runner on the server itself, a manager of the swarm. It pulls the image and deploys it, and nothing else. |

**Protect all of the following**, and protect the tags `v*` as well (Settings > Repository > Protected tags), or a release does not see them. Where things are on the server:

| Variable | What it is |
|---|---|
| `STACK_NAME` | The name of this product's own stack in the swarm. Not the name of 0.x's stack: the two stand side by side until 1.1.0. |
| `STACK_DIR` | A directory on the server for what a deploy has to keep there: the conf of 0.x, which `accounts:back` in the pipeline of `v1.0.0` puts in place again. Until 1.1.0. |
| `PROXY_NETWORK` | The Docker network on which the reverse proxy reaches the services behind it. |
| `DB_NETWORK` | The Docker network on which the databases are reached. |
| `PROXY_CONTAINER` | The name of the reverse proxy's container, or the beginning of it. |
| `PROXY_CONF` | The full path of this site's conf file, as the proxy reads it. |
| `PROXY_LOCK` | The full path of the file that every project deploying to this proxy locks while it changes a conf. |
| `OLD_STATIC_UPSTREAM` | `<name>:<port>` of 0.x's static service, on `PROXY_NETWORK`. It answers `/assets/` and `/fonts/` until 1.1.0. |
| `OLD_API_SERVICE` | The name of 0.x's API service in the swarm, which `accounts:back` in the pipeline of `v1.0.0` starts. Until 1.1.0. |

What is secret. Mask the ones of one line:

| Variable | What it is |
|---|---|
| `PROD_ENV` | The whole env file of the live service, after `configs/.env.example`. Type Variable or File. It needs `APP_ORIGIN` with the site's https address, `DATABASE_URL`, and the `SMTP_*` settings. A port in it is ignored, because the image has its own. **A value with a `#` in it stands in single quotes**, or everything from the `#` on would be lost. |
| `QA_EMAIL` | The address of an account on the live site that was made for `qa:e2e` and is nobody's. |
| `QA_PASSWORD` | Its password. |

To change a setting of the live service alone, edit `PROD_ENV` and run the last release's `deploy:production` again.

Each of the three suites (`pdf-editor-qa`, `pdf-editor-dast`, `pdf-editor-load`) is a repository in the same GitLab group, and has this project on its job token allowlist (Settings > CI/CD > Job token permissions). `QA_REF`, `DAST_REF` and `LOAD_REF` are `main` unless a pipeline is told otherwise.

## If it goes wrong

| Symptom | Cause | Fix |
|---|---|---|
| The pipeline is called "A runner tag is missing" and its jobs wait | One of the six is not set, or is protected | Set it without the protection |
| `Missing CI variables: …` in `test:release`, though they are set | They are protected and the tag is not | Protect `v*`, delete the tag and push it again |
| `The tag v1.2.3 is not the version in …` | A `package.json` was forgotten | Correct it on `main`, delete the tag, tag again |
| `PROD_ENV is not what this version needs` | A new setting, or a value the API refuses. The line above names it, and never its value | Edit `PROD_ENV` and run the job again. Nothing had changed |
| `What comes after the # would be dropped`, with the names of some settings | A value in `PROD_ENV` has a `#` and no quotes | Put the whole value in single quotes and run the job again. Nothing had changed |
| `The proxy leads to 0.x, and this release cannot move the accounts` | Somebody has gone back to 0.x | [first-deploy](first-deploy.md), "Move the accounts again". Nothing had changed |
| `The proxy did not take the new conf up, though nginx -t passed` | The running nginx found a fault that its own test does not, often in another site's conf. Its log names it | The new version runs behind the conf of the release before. Correct what the log names, then run the job again |
| `nginx -t failed with the new conf` | The proxy refuses it, or another site's conf is broken. nginx says which file and line | The confs are as they were, and nothing was deployed. Correct it and tag again |
| `Swarm rolled it back` | The new container did not stay up. The old one serves | `docker service logs` of the service on the server says why |
| A job runs for minutes and its log is empty | The runner took it and hangs. Whatever comes after it waits, and nothing says so | Cancel it, by force if it stays at "canceling", and run it again. The pipeline goes on from there |
| `Could not pull …` | [The registry keeps only the newest image](#what-the-registry-keeps) | Run this release's `build:image` again, then the deploy |
| A staging job fails and the live site is fine | That is what it is for | Read its report. Fix it on `main` and tag the next version: a tag that others have seen is not moved |

The way back is [rollback](rollback.md).
