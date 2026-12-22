# ADR-0001: pdf-editor-core is a pnpm monorepo in megalife-core's structure
Hub: [docs/README.md](../README.md)

- **Status:** Accepted
- **Date:** 2026-12-22
- **Plan references:** [PLAN-megalife-structure.md](../plans/PLAN-megalife-structure.md)

## Context

Eight Mile PDF 0.2 is one repository: a Vite and React 18 editor served by nginx, a Fastify and MySQL account API in `server/`, one stylesheet of 1,962 lines with its colours written in place, and a deploy on every push to `main`.

megalife is the family's reference structure. pencepal and html2doc were rebuilt to match it in December 2026, so that a convention, a test or a fix learnt in one product applies to the others without translation. The owner asked for the same here on 2026-12-22: the structure, the frameworks, the packages, the contexts, the suites and the look, with the colours kept.

## Decision

Eight Mile PDF is a GitLab group holding `pdf-editor-core`, `pdf-editor-qa`, `pdf-editor-dast` and `pdf-editor-load`. `pdf-editor-core` is this repository, with its history:

- **pnpm** workspaces, Node 26.12.1, TypeScript 7, at the family's versions.
- **`apps/api`**: NestJS 12 on Fastify 5, Drizzle over `pg`, Postgres 17.
- **`apps/client`**: the editor. Next 16, React 19, Mantine 9, under `/app`.
- **`apps/site`**: the public pages at `/`. Next 16, CSS Modules, no Mantine, static.
- **`packages/contracts`**: the schemas, the `ROUTES` table, the reasons, the limits, the shared words. `docs/openapi.json` is written from it.
- **`packages/tokens`**: every design value once.
- **One image, one service**, behind nginx, which splits by path. The pipeline runs only for a release tag, and tests the image on a sealed copy before the deploy.

Three things differ from the family on purpose: the open document lives in zustand ([ADR-0005](0005-the-open-document-lives-in-zustand-and-what-the-server-knows-in-rtk-query.md)), the editor has bounded contexts of its own ([ADR-0003](0003-the-editor-is-split-into-bounded-contexts-that-plug-into-one-registry.md)), and this repository is public ([ADR-0006](0006-core-is-public-and-what-would-help-an-attacker-is-kept-elsewhere.md)).

## Consequences

**Positive**

- The same commands, module shape, structural tests and pipeline as the other products.
- The public pages are pages of their own, no longer five copies of the editor with different titles.
- A deploy is a deliberate act, tested as the image that will run.

**Negative / trade-offs**

- Almost every file moves, and the editor changes framework. Recorded exports of the old editor are what shows that nothing was lost ([the status file](../plans/PLAN-megalife-structure-STATUS.md)).
- Four repositories where there was one, and a server process for pages that nginx used to serve as files.

## Alternatives considered

- **Keep Vite for the editor** and take only the repository's structure. Less work, and pdf.js is at home there. It lost because the owner asked for the frameworks too, and because the theme, the shell and the tests of the family are written for Next and Mantine.
- **One large release with the new features in it.** It lost because a rollback would take the features along.

## How it shows up in the code

- `pnpm-workspace.yaml` and the root `package.json`: the workspaces and every command.
- `packages/contracts/src/routes.ts` and `packages/tokens/src/index.ts`.
