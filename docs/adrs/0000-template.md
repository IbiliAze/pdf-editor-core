# ADR-NNNN: Title as a decision, not a topic
Hub: [docs/README.md](../README.md)

- **Status:** Proposed | Accepted | Superseded by `[ADR-NNNN](NNNN-slug.md)`
- **Date:** YYYY-MM-DD
- **Plan references:** the `docs/plans/` sections this grew out of

## Context

What was true before, what forced a choice, and what constraints applied. Two or three paragraphs at most.

## Decision

The rule the codebase now follows, stated so that a reviewer can check a diff against it. Name the files that embody it.

## Consequences

**Positive**

- What became possible, simpler or safer.

**Negative / trade-offs**

- What became harder or more expensive, and the follow-ups it created.

## Alternatives considered

Only the alternatives that were actually weighed, with the reason each lost.

## How it shows up in the code

- The module or file that implements it, as a path from the root in backticks.
- The test that holds it: the file, and the names of its cases in quotes.

---

Conventions: file name `NNNN-kebab-title.md`, numbers never reused, a row in `README.md` and one in the hub. Titles are decisions, not topics. About a page. Once a record is accepted it is superseded by another and not rewritten; only the paths and tests in its last section are kept up to date. `pnpm docs:check` checks the links.
