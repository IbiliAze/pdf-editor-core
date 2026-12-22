# ADR-0005: The open document lives in zustand, and what the server knows in RTK Query
Hub: [docs/README.md](../README.md)

- **Status:** Accepted
- **Date:** 2026-12-22
- **Plan references:** [PLAN-megalife-structure.md](../plans/PLAN-megalife-structure.md)

## Context

The family's clients keep their state in Redux Toolkit. 0.x keeps everything in zustand, the account included.

The open document is not like other state. It holds the bytes of PDFs and live pdf.js objects, which cannot be serialised, and it changes with every movement of the pointer while something is dragged. Redux Toolkit's checks, its dev tools and its immutable updates are all built for values that are small and plain.

## Decision

- **The document, the selection and undo** stay in zustand, in the contexts that own them. So does what is open on the screen: a dialog, a search.
- **Everything the server knows** (the account, the downloads) is RTK Query's, with endpoints made from `ROUTES`, as in the other products. So are the preferences of the shell.
- Neither store reads the other. A component may read both.
- A zustand selector that builds an object or an array is wrapped in `useShallow`, or its component renders for ever.

## Consequences

**Positive**

- The document's code moves as it is, and its tests with it.
- The account behaves as it does in the other products: one cache, one place where a 401 is handled.

**Negative / trade-offs**

- Two libraries for state in one app. Which one a thing belongs to is decided by one question: does the server know it?

## Alternatives considered

- **Redux for all of it**, with the checks switched off for the document. It would be one library by name only: the slices would hold what Redux asks slices not to hold.
- **zustand for all of it.** It lost because the account pages would then differ from every other product's.

## How it shows up in the code

- `apps/client/src/modules/document/application/`: the document's store.
- `apps/client/src/store/`: the Redux store. A context adds its own endpoints, as `modules/account/infrastructure/accountApi.ts` does.
