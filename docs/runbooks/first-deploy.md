# Deploy 1.0.0 and move the accounts
Hub: [docs/README.md](../README.md)

**Use this when:** 0.x serves the site and 1.0.0 is to take over. It is done once.
**You need:** everything in [release](release.md); the right to make a role and a database in Postgres; a shell on the server for "Go back to 0.x". A quiet hour.
**Related:** [ADR-0010](../adrs/0010-accounts-are-copied-from-mysql-once-with-their-sessions.md) on what is copied and why once; [staging](staging.md).

## How it works (30-second version)

1.0.0 is a new service in a stack of its own, beside the two of 0.x. `deploy:production` starts it and leaves the reverse proxy alone, so nobody is sent to it. Then a person starts `accounts:move`, which is `deploy/ci/move-accounts.sh`:

| | What happens | Who is served |
|---|---|---|
| 1 | It looks whether the new service runs this release, whether 0.x's static files can be reached, whether the proxy takes the new conf and the mail server the password, and rehearses the copy on the real accounts | 0.x, everybody |
| 2 | 0.x's API stops, so that no account can change | 0.x's pages. Nobody can sign in, and whoever has the editor open cannot download |
| 3 | The accounts are copied from MySQL to Postgres, all or none. MySQL is only read | the same |
| 4 | The proxy gets the new conf, and the job waits until it uses it | 1.0.0, everybody. Whoever was signed in still is |
| 5 | 0.x's API starts again, and nobody is sent to it | 1.0.0 |

If something fails or the job is cancelled between 2 and 4, 0.x's API is started again and the proxy is left alone. A job that is cancelled during 4 finishes it. Steps 2 to 4 take about as long as 0.x's API needs to stop, and a few seconds for the copy.

Both services of 0.x and its MySQL stay until 1.1.0. Its static service goes on answering `/assets/` and `/fonts/`, for a tab that was open before the switch. It cannot start without its API beside it, which is why that one comes back: do not stop it.

## Steps

1. **A person runs this.** Make a role and a database for the new service, as an administrator of Postgres. Let `psql` ask for the password, so that it is in no history:

   ```sql
   CREATE ROLE pdf_editor LOGIN;
   \password pdf_editor
   CREATE DATABASE pdf_editor OWNER pdf_editor;
   ```

   The container makes the tables itself when it starts.

2. **A person does this.** Set every CI variable that [release](release.md) lists. `PROD_ENV` is 0.x's env file with one more line, `DATABASE_URL=postgres://…`. Leave its `DB_*` lines in: the copy reads MySQL with them. 0.x took each line as it stood, and this version reads it as a shell would: **put every value with a `#`, a quote or a space at its end in single quotes**. A forgotten `#` is found before anything changes. If Postgres takes only encrypted connections and its certificate is its own, `DATABASE_URL` ends in `?sslmode=require&uselibpqcompat=true`: without the second, `require` also checks the certificate, and fails. If its `SMTP_*` settings have a user name, the mail server has to offer TLS.

3. Rehearse with a dump of the live MySQL on your own machine, in a [sealed copy](staging.md) of the image that will be released. **The dump holds people's addresses:** it stays on that machine, and you delete it afterwards.

   ```bash
   STAGING_ID=rehearsal bash deploy/staging/up.sh pdf-editor-core:staging-local /tmp/pdf-editor-rehearsal
   . /tmp/pdf-editor-rehearsal/staging.env
   docker run -d --name rehearsal-mysql --network "$STAGING_NETWORK" --network-alias old-mysql --label "$STAGING_LABEL" \
     -e MYSQL_DATABASE=old -e MYSQL_USER=old -e MYSQL_PASSWORD=rehearsal -e MYSQL_RANDOM_ROOT_PASSWORD=yes mysql:8.0
   # Once it answers, half a minute later:
   docker exec -i rehearsal-mysql mysql -h 127.0.0.1 -uold -prehearsal old < dump.sql
   docker exec "$STAGING_PG" psql -U pdf_editor -d pdf_editor -c 'TRUNCATE users CASCADE'
   docker exec -e DB_HOST=old-mysql -e DB_PORT=3306 -e DB_NAME=old -e DB_USERNAME=old -e DB_PASSWORD=rehearsal \
     "$STAGING_APP" node apps/api/dist/cli/accounts-import.main.js --rehearse
   ```

   It prints numbers and nobody's address:

   ```
   2 accounts (1 confirmed, 1 wanting news), 1 live sessions, 0 links in emails, 1 downloads.
   Rehearsed: all of it fits, and none of it was kept.
   ```

   Without `--rehearse` it copies them for good, and you can sign in to the copy as one of them. `down.sh` removes the MySQL too.

4. **A person looks at this, on the server.** Every limit of the new release counts by the visitor's address, so see that the proxy is told it. Open the site from a telephone, then read the proxy's last lines:

   ```bash
   docker logs --tail 20 <the proxy's container>
   ```

   The address at the beginning of the line has to be the telephone's or one of [Cloudflare's](https://www.cloudflare.com/ips-v4). **If it is a private one** (`10.…`, `172.16.…` to `172.31.…`, `192.168.…`), and the same for everybody, stop here: all visitors would share one count, and a handful of sign-ins would lock everybody else out. The proxy's port is then published through the swarm's own network, and has to be published in `host` mode first.

5. **A person runs this.** Tag `v1.0.0` as in [release](release.md), and **push `main` and the tag to GitLab alone**. 0.x still serves everybody, and what this version repairs in it can be read in the code and the changelog:

   ```bash
   git push "$(git remote get-url origin)" main v1.0.0
   ```

   `deploy:production` ends with:

   ```
   v1.0.0 runs, and nobody is sent to it: the proxy still leads to 0.x. accounts:move is next (docs/runbooks/first-deploy.md).
   ```

   Nothing has changed for anybody. The pipeline now waits, for as long as you like.

6. **A person runs this, after asking the owner.** Start the job `accounts:move`. Watch it, and do not close it. When it worked it ends with:

   ```
   <time>: people use the new version. 0.x's API was stopped at <time>: that is the time accounts:since takes, should you have to go back.
   ```

   Write the second time down. The job's log has it too.

7. **A person runs this**, once everything under "Verify" holds: `git push origin main v1.0.0`, which gives GitHub what GitLab has.

## Verify

- `https://pdf-editor.eightmile.co.uk/api/health` says `"version":"1.0.0"`.
- A browser that was signed in to 0.x still is, and lists its downloads.
- The numbers of the rehearsal and of the copy, both in the job's log, are the same or nearly: somebody may have signed up in between.
- An old address, `/privacy.html`, leads to `/privacy`.
- Sign up with an address of your own, follow the link in the email, and close the account again. It is the first email that the new service sends through the real mail server.
- `qa:e2e`, which starts by itself after the move, is green.

## If it goes wrong

| Symptom | Cause | Fix |
|---|---|---|
| `Nothing was changed.` | One of the questions before the move was answered with no. The line says which | Correct it and start the job again. 0.x was never stopped |
| `Nobody new could confirm an address` | The mail server cannot be reached or refuses the password. The line above has its code | Correct the `SMTP_*` settings in `PROD_ENV`, run `deploy:production` again, then this. 0.x was never stopped |
| `The copy would not work, and the line above says why` | The settings of MySQL in `PROD_ENV` are missing or wrong, or a row does not fit. In `PROD_ENV`, the line above names the setting | Correct `PROD_ENV`, run `deploy:production` again, then this |
| `0.x serves everybody again, as before.` | It failed after 0.x's API had stopped, and everything was put back | Read what is above it. Then start the job again |
| `The accounts had been copied already` or `may have been copied`, `and a second copy is refused` | The copy worked and the proxy did not take the conf, or the job was cancelled during the copy. The new database now has the accounts as they were then | Empty it, below, and start the job again |
| `The move did not end as it should, and the proxy's conf is the new one` | The conf before could not be put back either | Look at `/api/health` of the live site. If it names a version, people use the new one and the move is done. If not, start `accounts:back` |
| 1.0.0 failed before this job, and was corrected as 1.0.1 | Only the pipeline of `MOVE_RELEASE` has this job, and `deploy:production` says so | Set the CI variable `MOVE_RELEASE` to `v1.0.1` and run a new pipeline for that tag |
| `0.x's API was started and is not healthy after a minute and a half` | The way back did not work by itself | On the server, look at the log of that service. This is the one case in which people are without an API: do not leave it |
| `The database already has … accounts` | The accounts have been copied before, or somebody signed up with the new service by a way past the proxy | If the proxy still leads to 0.x, empty the new database, below |

**Empty the new database** only while the proxy leads to 0.x, because after that it holds the only copy of new accounts. As an administrator of Postgres, in the database of the new service:

```sql
TRUNCATE users CASCADE;
```

It says which other tables it emptied: `downloads`, `email_tokens`, `sessions`, `lead_profiles`.

### Go back to 0.x

For when 1.0.0 is live and cannot stay. It works until 1.1.0. If only a later release is bad and 1.0.0 was good, [rollback](rollback.md) is the page.

1. Say who would be left behind. On the server, in the new service's container, with the time you wrote down:

   ```bash
   docker exec <container> node apps/api/dist/cli/accounts-since.main.js 2026-12-27T10:00:00Z
   ```

   It prints a line with a time and an address for each, and how many they are. **These are people's addresses:** keep them out of a job's log, a ticket and a chat.

2. **A person runs this.** Start the job `accounts:back`, in the pipeline of any 1.0 release. It starts 0.x's API, waits until it is healthy, and gives the proxy the conf that the move kept. It ends with `People use 0.x again since <time>.`

3. Know what 0.x does not have: accounts made since the move, whose owners have to sign up again; passwords changed and downloads listed since then. **Whoever closed their account since the move has it again**, and nothing lists them. Each was sent an email that says so, which the mail server's log may show. Close those by hand in MySQL.

4. When the fault is found, the next release does the move again: empty the new database, set the CI variable `MOVE_RELEASE` to its tag, and go through this page from step 5.
