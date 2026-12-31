# Go back to an earlier release
Hub: [docs/README.md](../README.md)

**Use this when:** a release is live, people are affected, and a correction would take longer than going back.
**You need:** the right to run jobs of the release pipelines.
**Related:** [release](release.md); [first-deploy](first-deploy.md), "Go back to 0.x", for the way back from 1.0.0 to what was there before it.

## How it works (30-second version)

An earlier release comes back by deploying it again: its image, its nginx conf and its stack file, with `PROD_ENV` as it is now. There is one job for it, the `deploy:production` of that release's own pipeline. [The registry keeps only the newest image](release.md#what-the-registry-keeps), so `build:image` runs first.

**The database does not go back.** A migration is never undone, and the earlier release runs on the newer tables. So that this works, a migration of one release has to suit the release before it: a column is added in one release and taken away, at the earliest, in the one after the last that used it.

Swarm goes back by itself, without anybody, when a new container does not become healthy or does not stay up for a minute. This page is for a release that runs and is wrong.

## Steps

1. Decide how far. One release back is safe. For more than one, read the migrations in between (`apps/api/src/db/migrations`) and see that none took away what the earlier release reads.

2. In GitLab, open the pipeline of the release to go back to, by its tag. Run its `build:image` again. It takes a few minutes: the runner has most of it in its cache.

3. **A person runs this.** Run its `deploy:production` again. It ends with `v1.2.2 is live.`

   Do not start the jobs between the two again. That image was tested when it was released.

4. Say so where the team will see it, with the version that is live and the one that is not.

## Verify

- `https://pdf-editor.eightmile.co.uk/api/health` says the earlier version, and `"database":"ok"`.
- What was broken works.
- In the pipeline of the release you went back to, run `qa:e2e` again.

## If it goes wrong

| Symptom | Cause | Fix |
|---|---|---|
| `Could not pull …` | Step 2 was left out, or the registry's clean-up ran in between | Run `build:image` again, then the deploy at once |
| `PROD_ENV is not what this version needs` | A setting that the newer release brought or renamed | Put the old name beside the new one in `PROD_ENV`. The API reads only the settings it knows |
| `Swarm rolled it back` | The earlier release does not run on the newer tables | Go forward instead: correct the newer release and tag it |
| `test:release` fails in the old pipeline | It was started again, and need not be | Leave it. Only the two jobs above count |
| An open tab says that it could not load something | Its page is of the other release. Whatever a document needs is loaded when it is opened, so this can only be a tab without one | Its reader reloads the page |

When the fault is corrected, it is a new version with a new tag. A tag is not moved.
