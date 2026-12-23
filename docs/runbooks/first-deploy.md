# The move from 0.x, and the way back to it
Hub: [docs/README.md](../README.md)

**Use this when:** 1.0 is live and cannot stay, and no earlier 1.0 release was good either. If one was, [rollback](rollback.md) is the page.
**You need:** the right to run jobs of the release pipelines; a shell on the server.
**Related:** [ADR-0010](../adrs/0010-accounts-are-copied-from-mysql-once-with-their-sessions.md) on what was copied and why once; [release](release.md).

## How it works (30-second version)

The move was made on 2026-12-23, with 1.0.0. 0.x's API was stopped, its accounts were copied from MySQL to Postgres, and the reverse proxy was switched to the new service, which runs in a stack of its own. MySQL was only read.

It was the job `accounts:move`, and it is done once. No pipeline after that of `v1.0.0` has the job, and this repository no longer has its script. The steps, as they were followed, are this page in the tag: `git show v1.0.0:docs/runbooks/first-deploy.md`.

**Both services of 0.x and its MySQL stay until 1.1.0.** Its static service goes on answering `/assets/` and `/fonts/`, for a tab that was open before the switch. It cannot start without its API beside it, to which nobody is sent: do not stop that one either.

The way back is the job `accounts:back`. **Only the pipeline of `v1.0.0` has it**, whichever 1.0 release is live. It starts 0.x's API, waits until it is healthy, and gives the proxy the conf that the move kept.

## Steps

1. Say who would be left behind. On the server, in the new service's container, with the time at which 0.x's API was stopped. It is in the last lines of the log of `accounts:move`:

   ```bash
   docker exec <container> node apps/api/dist/cli/accounts-since.main.js 2026-12-27T10:00:00Z
   ```

   It prints a line with a time and an address for each, and how many they are. **These are people's addresses:** keep them out of a job's log, a ticket and a chat.

2. **A person runs this, after asking the owner.** In GitLab, open the pipeline of the tag `v1.0.0` and start the job `accounts:back`. It ends with `People use 0.x again since <time>.`

3. Know what 0.x does not have: accounts made since the move, whose owners have to sign up again; passwords changed and downloads listed since then. **Whoever closed their account since the move has it again**, and nothing lists them. Each was sent an email that says so, which the mail server's log may show. Close those by hand in MySQL.

## Verify

- `https://pdf-editor.eightmile.co.uk/api/health` names no version any more.
- An account that is older than the move signs in.

## Move the accounts again

When the fault is found. Until then `deploy:production` refuses every release: the new service would be put in front of people without the accounts that were made in 0.x since.

1. Take the jobs and their script back into the release that repairs it, by reverting the commit that removed them: `git log --oneline -- deploy/ci/move-accounts.sh` names it. Set `MOVE_RELEASE` in `.gitlab-ci.yml` to the new tag.

2. **A person runs this, and only while the proxy leads to 0.x**, because at any other time this is the only copy of new accounts. Empty the new database, as an administrator of Postgres:

   ```sql
   TRUNCATE users CASCADE;
   ```

   It says which other tables it emptied: `downloads`, `email_tokens`, `sessions`, `lead_profiles`.

3. Follow this page as it then is, from the step that tags the release.

## If it goes wrong

| Symptom | Cause | Fix |
|---|---|---|
| `0.x's API was started and is not healthy after a minute and a half` | 0.x's API does not come up. The proxy was left alone, and people still use the new version | On the server, look at the log of that service, then start the job again |
| `The conf of 0.x that the move kept in STACK_DIR is gone` | Somebody cleared that directory | Put the conf of 0.x there again, as `proxy-conf-of-0.x`. `git show 2635509^:pdf-editor.conf` is the last one |
| `Missing CI variables: …` | `STACK_DIR` or `OLD_API_SERVICE` was removed | Set it again ([release](release.md)). Both are needed until 1.1.0 |
| `The proxy leads to 0.x, and this release cannot move the accounts` in `deploy:production` | Somebody has gone back to 0.x | "Move the accounts again", above. Nothing had changed |
