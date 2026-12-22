# ADR-0007: The API keeps the paths, shapes and reasons of 0.x
Hub: [docs/README.md](../README.md)

- **Status:** Accepted
- **Date:** 2026-12-22
- **Plan references:** [PLAN-megalife-structure.md](../plans/PLAN-megalife-structure.md)

## Context

html2doc took new paths when it was rebuilt. Its callers were programs. Here the caller is an editor in a browser tab, which may have been open for days with somebody's unsaved work in it when a release goes out. After it, that tab still asks who is signed in and still records a download.

## Decision

`ROUTES` has the paths, the JSON and the reasons of 0.x, and the cookie is still `em_session`:

- Reasons are written `bad_credentials`, not in the family's camel case. New ones follow them.
- Times travel as `YYYY-MM-DD HH:MM:SS` in UTC, as MySQL gave them.

What did change, and what an old tab makes of it:

| Change | An old tab |
|---|---|
| Sign-up answers everybody `{ ok: true }`, with no cookie ([ADR-0008](0008-nobody-is-told-whether-an-address-has-an-account.md)) | shows "check your email", as it did for a known address |
| A download's `id` is a uuid | uses it as a key and nothing more |
| A field that is not known is refused | sends none |
| Signing in with a password that is too short is a wrong password (401), not a mistake in the form (400) | checks the length itself, and never sends one |
| No `x-ratelimit-*` headers. A limit that is reached says how long to wait, in `Retry-After` and in the answer | reads neither |
| `message` is worded better, and the framework's own refusals (404, 413, 429) have the shape of all others | shows the message, and reads 429 from the status |

## Consequences

**Positive**

- A release does not break the tab that somebody is working in.
- The recorded answers of the old API are a test of the new one.

**Negative / trade-offs**

- Two spellings of reasons in the family.

## Alternatives considered

- **The family's paths, with the old ones kept for a while.** Two sets of routes for a few days' benefit, and somebody has to remember to remove one.

## How it shows up in the code

- `packages/contracts/src/routes.ts`, and in `contracts.test.ts` "keeps the paths of 0.x" and "keeps the reasons that an editor opened before 1.0.0 reads".
- `scripts/parity/api.mjs`: the recorder. `scripts/parity/expected-api.json`: every difference that is meant, with why.
