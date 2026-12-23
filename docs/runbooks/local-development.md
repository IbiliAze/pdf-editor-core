# Run Eight Mile PDF on your own machine
Hub: [docs/README.md](../README.md)

**Use this when:** you set the repository up, or it ran yesterday and does not today.
**You need:** Docker, and [mise](https://mise.jdx.dev). No secret and no access to a server.
**Related:** [verify-pdf](../../.claude/skills/verify-pdf/SKILL.md), to check a PDF that the editor writes; [ADR-0001](../adrs/0001-pdf-editor-core-is-a-pnpm-monorepo-in-megalife-cores-structure.md).

## How it works (30-second version)

| Port | What | Started by |
|---|---|---|
| 5010 | the editor, at `/app` | `pnpm client:dev` |
| 5011 | the API, at `/api` | `pnpm api:dev` |
| 5012 | the public pages, at `/` | `pnpm site:dev` |
| 5013 | the three under one address, as in production | `pnpm dev:router` |
| 5438 | Postgres 17, in the container `pdf-editor-postgres-dev` | `pnpm db:up` |

The browser only ever talks to the address it was opened at. The editor's server hands `/api` on to `API_URL`, which is `http://localhost:5011` when nothing is said. The API refuses a write that comes from any address but `APP_ORIGIN` in `configs/.env`, which is `http://localhost:5010`.

A value in the shell wins over `configs/.env`. The database has two parts: `pdf_editor` is yours, and `pdf_editor_test` is emptied by the tests.

## Steps

1. The tools and the packages:

   ```bash
   mise install && pnpm install
   cp configs/.env.example configs/.env
   pnpm packages:build
   ```

   The example needs no change. `packages/contracts` and `packages/tokens` are used from their `dist`, so build them again whenever you change them or pull.

2. The database:

   ```bash
   pnpm db:up && pnpm db:migrate
   ```

   The last line is `migrations applied`. It says the same when there was nothing to do.

3. The API, in a terminal of its own:

   ```bash
   pnpm api:dev
   ```

   `Listening on port 5011. Emails are printed here.` is what you wait for.

4. The editor, in another:

   ```bash
   pnpm client:dev
   ```

   Open http://localhost:5010/app and drop a PDF on it. Everything but the download works without the API too.

5. An account. Press **Download PDF** in the editor and sign up with any address, such as `me@example.com`. Nothing is sent. The terminal of the API prints the email with its link: open it in the same browser, and you are signed in.

6. The public pages, when you work on them: `pnpm site:dev`, then http://localhost:5012. Dropping a file on one of them hands it to the editor, which works only when both have one address:

   ```bash
   pnpm dev:router
   ```

   It prints the address to open, http://localhost:5013, and what `APP_ORIGIN` has to be for somebody to sign in there.

## Tests

| Command | Needs |
|---|---|
| `pnpm --filter @pdf-editor/client test <file>` | nothing |
| `pnpm --filter @pdf-editor/api test <file>` | the database, for `*.int.test.ts` and `*.e2e.test.ts` |
| everything in [AGENTS.md, "Definition of done"](../../AGENTS.md) | the database |

The suites take `TEST_DATABASE_URL` and empty it. They refuse a database whose name does not end in `_test`, or in `_test_` and a word. Beside it they make one for each worker, with a number at the end. Two runs at the same time need two different ones:

```bash
docker compose -f docker-compose.dev.yml exec postgres createdb -U pdf_editor pdf_editor_test_mine
TEST_DATABASE_URL=postgres://pdf_editor:pdf_editor@localhost:5438/pdf_editor_test_mine pnpm --filter @pdf-editor/api test
```

## Verify

```bash
curl -s http://localhost:5010/api/health
```

It answers `{"ok":true,"database":"ok","version":"1.0.0",…}`. That went through the editor's server to the API, and from there to the database.

## If it goes wrong

| Symptom | Cause | Fix |
|---|---|---|
| `listen EADDRINUSE` | the port is taken, perhaps by another project | `lsof -nP -iTCP:5011 -sTCP:LISTEN` says by what. Leave it alone if it is not yours, and start with `PORT=5021` in front |
| Signing up or in answers 403, `forbidden_origin` | the address in the browser is not `APP_ORIGIN` | Open the one that is, or change `APP_ORIGIN` and start the API again. `127.0.0.1` is not `localhost` |
| You sign in and are still signed out | `SECURE_COOKIES` is `true` and the address has no https. Some browsers let `localhost` off, and Safari does not | `SECURE_COOKIES=false` in `configs/.env` |
| 429, `rate_limited` | the limits count here as well | Wait for as long as it says, or empty the counts: `docker compose -f docker-compose.dev.yml exec postgres psql -U pdf_editor -c 'delete from attempt_counters'` |
| Tests pass, and the typecheck says that something is not exported | the `dist` of a package is old | `pnpm packages:build` |
| `Migrations: try 1 failed: … Trying again`, or `Failed query` from the API | the container is not running. The migration keeps trying for 90 seconds, for a database that is only restarting | `pnpm db:up`. It waits until Postgres answers |
| The tests of the API say that suites were skipped | there is no `TEST_DATABASE_URL` | `configs/.env` is missing, or has no such line |

To begin again with an empty database: `pnpm db:down`, then `docker volume rm pdf-editor_pdf-editor-pgdata-17`, then step 2. That deletes every local account.
