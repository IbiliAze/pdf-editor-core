# Run a sealed copy of the whole service
Hub: [docs/README.md](../README.md)

**Use this when:** you want to try the image as the server will run it, run one of the three suites against it, or see why a staging job failed.
**You need:** Docker, and `openssl`. No secret, and no access to a server: the copy makes its own passwords.
**Related:** [release](release.md), which does all this in CI; [local-development](local-development.md), for working on the code.

## How it works (30-second version)

`deploy/staging/up.sh` starts one copy of an image on Docker networks that have no way out, so nothing that is done to it can reach the live site or anybody's mailbox:

| Container | What it is |
|---|---|
| `…-app` | the image, run as the stack runs it: not as root, nothing writable, its settings in a file |
| `…-nginx` | nginx with the real `deploy/nginx/pdf-editor.conf` |
| `…-pg` | a Postgres 17 of its own, in memory |
| `…-mail` | Mailpit, which takes every email and shows it. It wants TLS and a password, as the real mail server does |
| `…-old` | a stand-in for the static files of 0.x |
| `…-door` | only on your own machine: passes 127.0.0.1:5330 to nginx and 127.0.0.1:5331 to Mailpit |

Every one has the label `pdf-editor.staging=<id>`, which is what `down.sh` removes by. In the copy's network the site has its real name, and leads to the copy.

The copy has three accounts: one that is confirmed and has downloads, another that is confirmed, and one that is not.

## Steps

1. Build the image:

   ```bash
   docker build -t pdf-editor-core:staging-local .
   ```

   Its last step says `assert-clean-image: no settings, no source, no build tools, and not root`.

2. Start a copy. The second argument is a directory that is not there yet:

   ```bash
   STAGING_ID=mine bash deploy/staging/up.sh pdf-editor-core:staging-local /tmp/pdf-editor-mine
   ```

   It takes half a minute, and says where everything is.

3. Check it:

   ```bash
   bash deploy/staging/check.sh /tmp/pdf-editor-mine
   ```

   A line for each thing it looked at: every page and file, the headers, the old addresses, an account from sign-up to closing, two visitors counted apart, and that no container reaches the internet. The last line is `The copy is as it should be.` It cleans up after itself, so it can be run again.

4. Open https://localhost:5330. The browser warns about the certificate, which is the copy's own. The emails are at http://127.0.0.1:5331, and the accounts' passwords in `secrets.env` in the directory.

5. Remove it:

   ```bash
   bash deploy/staging/down.sh mine /tmp/pdf-editor-mine
   ```

   `Staging copy mine removed.`

## For a suite

`staging.env` in the directory has names, and `secrets.env` has passwords. A suite runs in a container on the copy's network, with both as `--env-file`:

| Name | What it is |
|---|---|
| `STAGING_NETWORK`, `STAGING_LABEL` | the network to join, and the label to put on what you start, so that `down.sh` removes it too |
| `STAGING_URL`, `STAGING_INSIDE_URL` | the site through nginx: by its real name, and as `staging-copy` for a suite that refuses the real name |
| `STAGING_API_URL` | the API itself, past nginx |
| `STAGING_ORIGIN` | what the links in emails begin with, and the only origin a write is taken from |
| `STAGING_MAIL_URL` | Mailpit |
| `STAGING_CA` | the certificate to trust, a file on this machine |
| `STAGING_EDGE_NETWORK`, `STAGING_EDGE_HOST` | where Cloudflare would stand. A caller there says who the visitor is in `CF-Connecting-IP`, and is believed. From anywhere else that header changes nothing |
| `STAGING_APP`, `STAGING_NGINX`, `STAGING_PG`, `STAGING_MAIL` | the containers |
| `STAGING_DATABASE_URL` | the database, with its password (in `secrets.env`) |
| `STAGING_USER_*`, `STAGING_OTHER_*`, `STAGING_UNCONFIRMED_*` | `_EMAIL` and `_PASSWORD` of the three accounts (in `secrets.env`) |

The limits are the live site's. Everybody who comes by 127.0.0.1:5330 is one visitor, who may sign up five times an hour. A new copy begins to count again.

`STAGING_PUBLISH=no` leaves out the door, as CI does: then the links in emails have the real name, and lead to the copy only from inside its network.

## If it goes wrong

| Symptom | Cause | Fix |
|---|---|---|
| `Publishing it on 127.0.0.1:5330 and :5331 (are they taken?) failed` | Another copy, or another program, has the port | Remove that copy, or set `STAGING_PORT` and `STAGING_MAIL_PORT` |
| `Starting the app failed`, with its last lines | The image does not start. A setting is named, or the migration's error | It is what the server would have met. Correct it and build again |
| `Finding sixteen free addresses … failed` | Eight copies or nginx tests at once | Remove one |
| `400` on http://localhost:5330 | It is https only | Open https://localhost:5330 |
| The app is killed after a while | Docker is short of memory. A copy takes about 400 MB, and more under load | Stop another project's containers, or give Docker more |
| A copy is gone that you had left running | `up.sh` first removes copies that are older than a day (three hours in CI) | Start a new one |
| `Something of staging copy … is left` | A container of yours is on its network without the label | `docker network inspect` names it |
