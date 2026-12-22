# Architecture
Hub: [docs/README.md](docs/README.md)

Eight Mile PDF edits PDFs in the browser. The server keeps accounts and a list of what each downloaded, and never sees a document. This page is the map: what the parts are, what may depend on what, and what holds the shape. Why each part is as it is stands in the [records](docs/adrs/README.md).

It grows with [the rebuild](docs/plans/PLAN-megalife-structure-STATUS.md). The API is here; the editor and the site get their sections with their phases.

## The repository

| Path | What it is |
|---|---|
| `apps/api` | NestJS 12 on Fastify 5, Postgres 17 through Drizzle: accounts, sessions, downloads, the list of leads |
| `packages/contracts` | A zod schema for every request and answer, the route table `ROUTES`, the reasons for refusing, the limits, and words and links that more than one part needs. It imports nothing but zod |
| `packages/tokens` | Every colour, radius, size and duration, once |
| `configs` | `.env.example`. `configs/.env` is git-ignored |
| `scripts` | The documents' check, and the recorders that compare the rebuilt parts with 0.x |

`apps/api` reads the packages' build when it runs and their source in tests. After a change in `packages/`: `pnpm packages:build`.

## Inside the API

`apps/api/src` has five parts:

| Folder | What it is |
|---|---|
| `config` | The environment, checked once as the API starts |
| `db` | The schema, one file for each context; the migrations and what runs them; the unit of work; the move of the accounts from 0.x |
| `shared` | The kernel: what the contexts meet through. It names none of them |
| `modules` | The four contexts |
| `cli` | Commands for whoever runs the server: the list of leads, new accounts, the account import |

Each context has up to four layers, and imports go inwards only:

- `presentation`: controllers, guards, and the mappers that turn a row into an answer
- `application`: one class for each use case, and the ports it needs
- `domain`: rules and types, with no Nest and no database in them
- `infrastructure`: what implements the ports: repositories, the password hasher, the timers

## The API's contexts

An arrow means "may depend on". `ALLOWED_EDGES` in `apps/api/src/modules/boundaries.test.ts` holds the code to it, and `pnpm docs:check` holds this page to `ALLOWED_EDGES`.

```mermaid
flowchart LR
  identity
  platform
  downloads --> identity
  leads --> identity
  leads --> downloads
```

| Context | What it holds | Depends on |
|---|---|---|
| `identity` | Signing up and in, the links in emails, sessions and the guard, limits, deleting an account. Owns `users`, `sessions`, `email_tokens`, `attempt_counters` | nothing |
| `downloads` | Recording a download and listing them: a name, a number of pages, a size. Owns `downloads` | `identity` |
| `leads` | Who wants news and where they came from, and the list of them. Owns `lead_profiles` | `identity`, `downloads` |
| `platform` | Health | nothing |

`identity` needs two things of other contexts and names neither. It says who wants news through `LEAD_BOOK`, and it deletes an account through `ACCOUNT_ERASERS`, to which each context adds the eraser of its own rows. Both are ports of `apps/api/src/shared/ports`, bound in `leads` and in `app.module.ts`.

## How a request goes through

1. The Fastify hook in `bootstrap.ts` sets the headers every answer has, and refuses a write that a page of another site made.
2. `RouteLimitGuard` counts it against its route's limit in `ROUTES`, by the visitor's address.
3. `SessionGuard`, on a route that `ROUTES` marks, looks the cookie up by its hash and attaches the account.
4. The controller parses the request with the schema `ROUTES` names, and calls one use case.
5. A refusal is a `DomainError` with a reason. `DomainExceptionFilter` alone turns it into a status, and writes down what was a fault, without secrets.

What an answer must not wait for, an email above all, is handed to `Afterwards` and runs once the answer has gone ([ADR-0008](docs/adrs/0008-nobody-is-told-whether-an-address-has-an-account.md)). Stopping the API waits for it.
