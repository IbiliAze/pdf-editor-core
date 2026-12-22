# ADR-0002: The API is split into bounded contexts that own their tables
Hub: [docs/README.md](../README.md)

- **Status:** Accepted
- **Date:** 2026-12-22
- **Plan references:** [PLAN-megalife-structure.md](../plans/PLAN-megalife-structure.md)

## Context

The API is small: accounts, and a list of downloads. In 0.x its routes call SQL helpers directly, and the news preference, which is about people as leads, is two columns of the row that holds their password hash.

## Decision

`apps/api/src/modules/<context>/` has four layers, `domain`, `application`, `infrastructure` and `presentation`, and four contexts:

| Context | Owns | Holds |
|---|---|---|
| `identity` | `users`, `sessions`, `email_tokens`, `attempt_counters` | sign-up, sign-in, links in emails, the session guard, deletion |
| `downloads` | `downloads` | recording and listing downloads |
| `leads` | `lead_profiles` | the news preference, where a sign-up came from, the CSV of people who said yes |
| `platform` | nothing | health |

- A context reads and writes its own tables and no other's. It reaches another through a port: one of the kernel's, in `apps/api/src/shared/ports`, or one that the owner offers and that only reads.
- `domain` imports nothing but itself, the kernel's errors, and the two packages, which hold plain values. A use case is one class with one `execute`.
- An account is deleted by one eraser for each context, and `identity` removes the row last.
- Every constructor parameter is `@Inject(TOKEN)`. Only the exception filter gives an HTTP status.

## Consequences

**Positive**

- Which code may touch a password hash is a folder, not a habit.
- The list of leads can move to a system of its own without touching sign-in.

**Negative / trade-offs**

- More files than an API of thirteen routes needs. The gain is that they are the same files as in the other products.

## Alternatives considered

- **Leads inside `identity`.** Fewer files. It lost because consent to news has its own rules (when it was given, how it is withdrawn, who exports it), and none of them is about signing in.

## How it shows up in the code

- `apps/api/src/modules/boundaries.test.ts`: `ALLOWED_EDGES`, the only dependencies there may be.
- `apps/api/src/modules/tables.test.ts`: which context owns which table.
- `apps/api/src/modules/users.test.ts`: every query about an account names the account it is for.
