# ADR-0010: Accounts are copied from MySQL once, with their sessions
Hub: [docs/README.md](../README.md)

- **Status:** Accepted
- **Date:** 2026-12-22
- **Plan references:** [PLAN-megalife-structure.md](../plans/PLAN-megalife-structure.md), "1.0.0 and the account move"

## Context

0.x keeps its accounts in MySQL. The family keeps them in Postgres, and 1.0.0 does too. People have accounts, are signed in, and have links in their inbox. None of them should notice.

0.x keeps a password as a bcrypt hash, and a session and a link as a SHA-256. All three mean the same in 1.0.0, so all three can be copied without anybody knowing what they stand for.

## Decision

`pnpm accounts:import` copies every account with its password's hash, its answer about news and where it came from, its downloads, the sessions that have not ended, and the links that still work.

- **It runs once, into a database with no account in it.** A second run is refused.
- **All of it or none.** The old database is read in one read-only transaction and the new one written in one. What was written is counted and compared with what was read before it is kept.
- **It never writes to MySQL**, which stays as it is and is the way back.
- **`--rehearse` does all of it and keeps nothing.**
- Not copied: the browser and the address that 0.x noted for each session, when it was last used, and links and sessions that have ended.

## Consequences

**Positive**

- Nobody is signed out, and no email already sent stops working.
- The move can be tried on the real data as often as wanted before it counts.

**Negative / trade-offs**

- Between stopping the old API and starting the new, nobody can sign in. An editor of 0.x that was open from before takes the silence for "not signed in", so its reader cannot download until the move is done. It takes minutes, and what they have open stays open.
- An account made after the move is not in MySQL. If 1.0.0 has to be taken back, `pnpm accounts:since` says whose they are.
- 0.x kept an address as it was typed. It is written in small letters from now on.

## Alternatives considered

- **Repeating the import, adding what is new.** It would bring back an account that was deleted in between, which is the one thing a deletion must rule out.
- **Moving people as they sign in**, with both databases running. Weeks of two systems, for a list of accounts that takes seconds to copy.
- **Staying on MySQL.** The only product of the family that would.

## How it shows up in the code

- `apps/api/src/db/legacy/`: `legacy-database.ts` reads, `import-accounts.ts` copies.
- `apps/api/src/db/legacy/import-accounts.int.test.ts`: "copies everybody with what is theirs, at the times it happened", "refuses a database that has an account, and changes nothing in it", "keeps nothing when one row does not fit".
- `scripts/parity/accounts.mjs`: people sign up with 0.x, are imported, and use 1.0.0 with the session, the password and the links they had.
