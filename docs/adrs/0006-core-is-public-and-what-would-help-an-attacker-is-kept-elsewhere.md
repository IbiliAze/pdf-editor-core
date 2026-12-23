# ADR-0006: Core is public, and what would help an attacker is kept elsewhere
Hub: [docs/README.md](../README.md)

- **Status:** Accepted
- **Date:** 2026-12-22
- **Plan references:** [PLAN-megalife-structure.md](../plans/PLAN-megalife-structure.md)

## Context

This repository is mirrored on GitHub, where anybody can read it. That is wanted: the promise that nothing is uploaded can be read in the code. megalife's repositories are private, so its documents name servers, runners and secrets freely. The same documents here would be a map for a stranger.

## Decision

- **Host names, runner names, addresses and paths on the servers** are CI variables. A file here names the variable.
- **Runbooks are here, and name variables.** How a release, the move of the accounts and the way back go is read here by everybody. The values of the variables, and what is about one particular server, are kept where only the project's members can read them.
- **What is known to be weak, and the threat model,** are in the private `pdf-editor-dast`. A weakness is described here once its fix is live.
- **`pdf-editor-qa`, `pdf-editor-dast` and `pdf-editor-load` are private.**
- A branch that shows a weakness still live is pushed to GitLab alone until the release that ends it has been deployed.

## Consequences

**Positive**

- Publishing the code gives away nothing about where it runs.

**Negative / trade-offs**

- Some documents are in another place, and the hub can only say that they are there.
- Whoever writes a runbook has to ask who may read it.

## Alternatives considered

- **Make core private.** Simpler, and the owner decided against it on 2026-12-22.

## How it shows up in the code

- `.gitlab-ci.yml`: tags of runners and names of hosts are variables.
- `SECURITY.md`: how to report something.
