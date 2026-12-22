# Verb-phrase title: what the reader will get done
Hub: [docs/README.md](../README.md)

**Use this when:** the symptom you see or the task you have.
**You need:** access (a shell on the server, `psql`), tools and settings (locally `configs/.env`; in production the env secret).
**Related:** the records behind the mechanism, and other runbooks.

## How it works (30-second version)

Just enough of the mechanism to act safely: the tables and columns involved, and the constants that matter, with their values and the file that defines them. Link the record for the why and do not repeat it.

## Steps

1. What to do, with the command in a fenced block:

   ```bash
   pnpm something
   ```

   What it prints when it worked, and what it means if you see something else.

2. The next step. A step that writes to production starts with **A person runs this**, and says what to check first.

## Verify

How to know that it worked: the row, the log line or the answer that should have changed.

## If it goes wrong

| Symptom | Cause | Fix |
|---|---|---|
| what you see | why | what to do, or which runbook to open |

And the way back, where there is one.

---

Conventions:

- The file name is `<topic>.md`. Extend a runbook before adding one, and add a row to [README.md](README.md) in this folder and to [the hub](../README.md).
- The `Hub:` line is the second line.
- Every fact is looked up: tables and columns in `apps/api/src/db/schema/`, settings in `apps/api/src/config/app-config.ts` and `configs/.env.example`, commands in the root `package.json`, log lines in the code that writes them, constants in the file that defines them.
- Every command was run once, and the page says what it printed.
- No credentials, no values from `configs/.env` or from the env secret, and no email address copied out of a log.
- 80 to 250 lines. If it is longer, it is two runbooks.
