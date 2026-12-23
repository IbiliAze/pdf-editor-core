# Eight Mile PDF's documents

Every document is on this page, and each links back here on its second line. `pnpm docs:check` holds both, and that no link leads nowhere.

**The repository has been rebuilt** in megalife-core's structure, and 1.0.0 is live since 2026-12-23. [The plan's status](plans/PLAN-megalife-structure-STATUS.md) says what was done and what is next.

## Where to start

| You want to | Read |
|---|---|
| know what Eight Mile PDF is | [README.md](../README.md) |
| run it on your machine | [runbooks/local-development.md](runbooks/local-development.md) |
| change it | [AGENTS.md](../AGENTS.md), then [CONTRIBUTING.md](../CONTRIBUTING.md) |
| find your way in it | [ARCHITECTURE.md](../ARCHITECTURE.md) |
| know why something is as it is | [adrs/](adrs/README.md) |
| know what is being built now | [the plan's status](plans/PLAN-megalife-structure-STATUS.md) |

## At the root

| Document | What it is |
|---|---|
| [README.md](../README.md) | What Eight Mile PDF is, what it does and does not do, and how to run it. |
| [AGENTS.md](../AGENTS.md) | For an assistant or a person about to change the code: the rules, the commands, the definition of done. |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | How a change is made: the conventions, what must not be in a public repository, dependencies, releases. |
| [ARCHITECTURE.md](../ARCHITECTURE.md) | The map: the parts, the contexts and what may depend on what, how a request goes through. |
| [SECURITY.md](../SECURITY.md) | How to report a weakness, what there is to lose, what protects it, and what is stored for how long. |
| [CLAUDE.md](../CLAUDE.md) | Notes for Claude Code, and the traps of working with PDFs. |
| [CHANGELOG.rst](../CHANGELOG.rst) | What changed in each release. |

## Records

One page for each decision: what, why, what it costs, and where it is in the code. [adrs/README.md](adrs/README.md) is the index with their status, and [adrs/0000-template.md](adrs/0000-template.md) the start of a new one.

| Record | Decision |
|---|---|
| [adrs/0001](adrs/0001-pdf-editor-core-is-a-pnpm-monorepo-in-megalife-cores-structure.md) | pdf-editor-core is a pnpm monorepo in megalife-core's structure. |
| [adrs/0002](adrs/0002-the-api-is-split-into-bounded-contexts-that-own-their-tables.md) | The API is split into bounded contexts that own their tables. |
| [adrs/0003](adrs/0003-the-editor-is-split-into-bounded-contexts-that-plug-into-one-registry.md) | The editor is split into bounded contexts that plug into one registry. |
| [adrs/0004](adrs/0004-a-document-never-leaves-the-browser.md) | A document never leaves the browser. |
| [adrs/0005](adrs/0005-the-open-document-lives-in-zustand-and-what-the-server-knows-in-rtk-query.md) | The open document lives in zustand, and what the server knows in RTK Query. |
| [adrs/0006](adrs/0006-core-is-public-and-what-would-help-an-attacker-is-kept-elsewhere.md) | Core is public, and what would help an attacker is kept elsewhere. |
| [adrs/0007](adrs/0007-the-api-keeps-the-paths-shapes-and-reasons-of-0x.md) | The API keeps the paths, shapes and reasons of 0.x. |
| [adrs/0008](adrs/0008-nobody-is-told-whether-an-address-has-an-account.md) | Nobody is told whether an address has an account. |
| [adrs/0009](adrs/0009-every-design-value-is-written-once-and-marks-on-a-page-have-no-dark-scheme.md) | Every design value is written once, and marks on a page have no dark scheme. |
| [adrs/0010](adrs/0010-accounts-are-copied-from-mysql-once-with-their-sessions.md) | Accounts are copied from MySQL once, with their sessions. |
| [adrs/0011](adrs/0011-documents-are-kept-in-the-browser-they-were-opened-in.md) | Documents are kept in the browser they were opened in. |
| [adrs/0012](adrs/0012-every-kind-of-file-is-made-from-what-the-page-shows.md) | Every kind of file is made from what the page shows, and none from the original. |
| [adrs/0013](adrs/0013-text-is-recognised-by-an-engine-that-we-serve-ourselves.md) | Text in a scan is recognised in the browser, by an engine that we serve ourselves. |

## Runbooks

What to run and what you should see. [runbooks/README.md](runbooks/README.md) is the index, and [runbooks/_template.md](runbooks/_template.md) the start of a new one.

| Runbook | Use it when |
|---|---|
| [local-development](runbooks/local-development.md) | You set the repository up, or it does not start. |
| [staging](runbooks/staging.md) | You want to try the image as the server will run it, or run a suite against it. |
| [release](runbooks/release.md) | A version should reach people, or a pipeline says that a CI variable is missing. |
| [first-deploy](runbooks/first-deploy.md) | 1.0 is live and cannot stay, and people have to go back to 0.x. Until 1.1.0. |
| [rollback](runbooks/rollback.md) | A release is live and cannot stay. |

## Skills

A recipe for a common piece of work, for an assistant and just as good for a person.

| Skill | Use it for |
|---|---|
| [verify-pdf](../.claude/skills/verify-pdf/SKILL.md) | Checking in a real browser that a change does the right thing to the downloaded PDF. |

## Plans

| Document | What it is |
|---|---|
| [plans/PLAN-megalife-structure.md](plans/PLAN-megalife-structure.md) | The plan for 1.0.0 to 1.4.0, as the owner approved it. |
| [plans/PLAN-megalife-structure-STATUS.md](plans/PLAN-megalife-structure-STATUS.md) | What has happened: the phases, the numbers, decisions, findings, what is next. |

## Written by a program

Not to be edited by hand. A test fails when it is out of date.

| File | Written by |
|---|---|
| `docs/openapi.json` | `pnpm contracts:openapi`, from the contracts |

## Keeping this current

A new document gets its row here, and in the index of its folder. A document that is wrong is worse than none: correct it in the change that made it wrong.
