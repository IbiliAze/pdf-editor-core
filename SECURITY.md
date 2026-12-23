# Security
Hub: [docs/README.md](docs/README.md)

## Reporting a vulnerability

Write to **info@eightmile.co.uk**. Say what you found, how to see it, and what it lets somebody do. Please do not open a public issue, do not look at other people's accounts beyond what it takes to show the problem, and do not test with load. Never send a PDF that is private: say how to make one that shows it.

## Supported versions

Only the release that runs at https://pdf-editor.eightmile.co.uk. A fix goes out as the next release.

## What there is to lose

| What | What stands in the way |
|---|---|
| **What is in somebody's PDF** | It never leaves their browser. There is no route that takes it, and the pages may talk to nothing but this site |
| **What somebody redacted** | It is taken out of the file and not covered |
| **An account**: an email address, and a list of names of files | Counted passwords, a cookie that no script can read, the password again before the account is deleted |
| **Whether somebody has an account** | Every answer is the same with one and without |

## The controls

**The document stays in the browser** ([ADR-0004](docs/adrs/0004-a-document-never-leaves-the-browser.md)). The API's largest request is 64 KB and holds a file's name, a number of pages and a size. A content security policy (`connect-src 'self'`) lets no page send anything to another host. The recorder of exports and the browser suite watch every request that is made while a document is edited.

**What is withheld is not in the file.** A page that is redacted is drawn, and goes into a new file as a picture. When something was left out, every page that is kept is first cut loose from what it could reach, on a list of what may come along. `withheldContent.test.ts` looks through every byte of what is written, for a word that must be gone.

**A PDF comes from somebody else.** pdf.js reads and draws it, and what would run the scripts in it is not part of the editor. The content security policy lets no text be run as code.

**Passwords** are bcrypt hashes at cost 12, made on threads of their own. Ten wrong ones in fifteen minutes for an address, and the next is refused unread. A password that opens a protected PDF is used in the browser and never sent.

**Nobody is told whether an address has an account** ([ADR-0008](docs/adrs/0008-nobody-is-told-whether-an-address-has-an-account.md)), not by an answer, a cookie, or the time it took.

**Sessions and the links in emails** are random, and only their SHA-256 is stored. The cookie `em_session` is `httpOnly`, `SameSite=Lax`, and secure in production. A link works once: 24 hours to confirm an address, 60 minutes for a new password. A new password ends every other session.

**One account and another.** The account comes from the session and never from the request, and every query on an account's rows takes it first. `users.test.ts` reads the source for one that does not.

**Other sites** cannot act for somebody who is signed in: there is no CORS, and a write that a page of another site made is refused.

**Limits** count each visitor by address on every route that costs something. An address is believed only from the proxy in front.

**The API's logs** hold no password, cookie, link that works or email address: `redaction.ts` masks what looks like one. A refusal gives a reason, and never what went wrong inside.

**Settings** are checked before the API starts, and in production it refuses an address without https and a cookie that is not secure. No env file is in the image.

**A release is attacked before it is deployed.** The other suites run against a sealed copy of its image, and a serious finding stops it. It also needs an audit without a high or critical advisory in a production dependency, and a static analysis without a finding (`pnpm security:sast`).

## What is stored, and for how long

| What | How long |
|---|---|
| An account: email, password hash, when it was made and confirmed | until its owner deletes it |
| Whether it wants news, since when, and where it signed up from | with the account |
| A session | 30 days, or until signing out |
| A link that was emailed | until it is used or has ended |
| A download: the file's name, its pages, its size and the time | with the account |
| Counts of requests by address, and of wrong passwords by email | about two hours at the most |
| The server's backups | until they are replaced in turn |

In the browser: the look somebody chose, the signatures they made, until they remove them, that a card was dismissed, and where they came from until the tab is closed. The cookies page lists each by name, and a test holds it to the code.

## When something has leaked

| What | What to do |
|---|---|
| Somebody's password or session | They choose a new password, which ends every other session |
| The database's password | Change it in Postgres and in the settings, then deploy the same release again ([release](docs/runbooks/release.md)) |
| The mail account's password | End it with whoever runs the mail server, make a new one, and change it the same way. Whoever has it can write as us |
| A secret in a commit | Change the secret. Deleting it in a later commit does not take it back, and this repository has a public copy |
