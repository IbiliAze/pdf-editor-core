# Architecture decision records
Hub: [docs/README.md](../README.md)

Why Eight Mile PDF is as it is. Each record says what was decided, why, what it costs, and which code and tests hold it. Start a new one from [0000-template.md](0000-template.md).

The numbers are not used again: comments in the code point at them. A new one is "Proposed" until the owner has agreed. A path in a record that is not there yet belongs to a phase of [the plan](../plans/PLAN-megalife-structure.md) that is still to come.

| ADR | Decision | Status |
|---|---|---|
| [0001](0001-pdf-editor-core-is-a-pnpm-monorepo-in-megalife-cores-structure.md) | pdf-editor-core is a pnpm monorepo in megalife-core's structure | Accepted |
| [0002](0002-the-api-is-split-into-bounded-contexts-that-own-their-tables.md) | The API is split into bounded contexts that own their tables | Accepted |
| [0003](0003-the-editor-is-split-into-bounded-contexts-that-plug-into-one-registry.md) | The editor is split into bounded contexts that plug into one registry | Accepted |
| [0004](0004-a-document-never-leaves-the-browser.md) | A document never leaves the browser | Accepted |
| [0005](0005-the-open-document-lives-in-zustand-and-what-the-server-knows-in-rtk-query.md) | The open document lives in zustand, and what the server knows in RTK Query | Accepted |
| [0006](0006-core-is-public-and-what-would-help-an-attacker-is-kept-elsewhere.md) | Core is public, and what would help an attacker is kept elsewhere | Accepted |
| [0007](0007-the-api-keeps-the-paths-shapes-and-reasons-of-0x.md) | The API keeps the paths, shapes and reasons of 0.x | Accepted |
| [0008](0008-nobody-is-told-whether-an-address-has-an-account.md) | Nobody is told whether an address has an account | Accepted |
| [0009](0009-every-design-value-is-written-once-and-marks-on-a-page-have-no-dark-scheme.md) | Every design value is written once, and marks on a page have no dark scheme | Accepted |
| [0010](0010-accounts-are-copied-from-mysql-once-with-their-sessions.md) | Accounts are copied from MySQL once, with their sessions | Accepted |
| [0011](0011-documents-are-kept-in-the-browser-they-were-opened-in.md) | Documents are kept in the browser they were opened in | Proposed |
| [0012](0012-every-kind-of-file-is-made-from-what-the-page-shows.md) | Every kind of file is made from what the page shows, and none from the original | Proposed |
| [0013](0013-text-is-recognised-by-an-engine-that-we-serve-ourselves.md) | Text in a scan is recognised in the browser, by an engine that we serve ourselves | Proposed |
