# ADR-0008: Nobody is told whether an address has an account
Hub: [docs/README.md](../README.md)

- **Status:** Accepted
- **Date:** 2026-12-22
- **Plan references:** [PLAN-megalife-structure.md](../plans/PLAN-megalife-structure.md)

## Context

0.x meant to keep this secret and did not. Signing up with a new address answered with the account and a session. Signing up with a known one answered without. Anybody could type an address and learn whether its owner uses this tool. Signing in was also quicker for an address that has no account, because no password was compared.

Closing sign-up alone would not be enough. After signing up with an address and a password of their own, a stranger could try to sign in with the two: it would work if the account was new, and fail if somebody already had it.

## Decision

- **Sign-up answers `{ ok: true }` to everybody**, after the same work, and sets no cookie. A new address is sent a link that confirms it and signs its owner in. A known one is sent an email that says so, with a link to choose a new password.
- **An account that is not confirmed cannot sign in.** It is refused as a wrong password is, in the same words, which tell everybody to open the emailed link if they have just signed up. If the password was right, the link is sent again. It is counted as a wrong password too, or the eleventh try would tell the two apart.
- **Signing in takes the same time** whether or not there is an account: a password is always compared.
- **Asking for a link again, and forgetting a password, answer `{ ok: true }` to everybody.** No answer waits for an email to be sent.
- The same email is not sent to an account again within two minutes, whoever asks. The one that a sign-up sends to a known address is not sent while a link to choose a new password is open, so that nobody can end that link by typing somebody's address.

Sessions from before 1.0.0 that belong to an unconfirmed account go on working. They were given by 0.x, and say nothing to a stranger.

## Consequences

**Positive**

- The answers, the cookies and the time taken are the same for an address with an account and one without.

**Negative / trade-offs**

- A new visitor has to open the email before they are signed in, where 0.x signed them in at once and then asked for the same. The editor waits, and carries on with the download by itself when the link is opened in the same browser.
- Opening the link on a phone signs the phone in. The person then signs in on the computer.

## Alternatives considered

- **Say it plainly**, as many sites do ("this address has an account"). Kinder to somebody who forgot. It lost because this project promised otherwise from the start.

## How it shows up in the code

- `apps/api/src/modules/identity/application/use-cases/`: `sign-up.use-case.ts`, `sign-in.use-case.ts`, `resend-verification.use-case.ts`, `forgot-password.use-case.ts`.
- `apps/api/test/accounts.e2e.test.ts`, "nobody is told whether an address has an account".
- The DAST suite compares the answers, the cookies and the times.
