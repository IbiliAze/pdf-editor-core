# Contributing
Hub: [docs/README.md](docs/README.md)

Eight Mile PDF is Eight Mile's own software, with its source in public. A problem or an idea is welcome as an [issue](https://github.com/IbiliAze/pdf-editor-core/issues/new/choose). Code is written by people, and assistants, whom the owner has asked. This page is for them. The rules of the code, the commands and the definition of done are in [AGENTS.md](AGENTS.md), and are not repeated here.

## Before you start

- Work on something the owner asked for, or ask first.
- Set up with [local-development](docs/runbooks/local-development.md).
- Read the [records](docs/adrs/README.md) of what you will touch. If your change goes against one, write the new decision down first.

## This repository is public

- No host, address, runner, network or path of a server goes into it. What a deploy needs of these comes from CI variables ([ADR-0006](docs/adrs/0006-core-is-public-and-what-would-help-an-attacker-is-kept-elsewhere.md)).
- A weakness that is still live is not described here, in a commit or in an issue.
- Never commit or paste a secret, and never print `configs/.env`. If one gets out, say so at once: it has to be changed, and deleting it is not enough.
- No document of a real person goes into a test, an issue or a picture. The tests write their own PDFs.

## Conventions

- **Match what is there**: its names, its layers, its way of writing a comment.
- **A comment says why.** A trade-off, a trap, a number's reason. Not what the next line does, and not what the code used to be.
- **Types**: strict everywhere, explicit on what is exported. A set of fixed values is a list in `packages/contracts/src/vocabulary.ts`.
- **A message is for the person who has to fix it.** It says what to do.
- **British spelling** in what people read. Plain words. No exclamation marks and no emoji.

## The editor

- **What is drawn on the screen and what is written into the file agree.** Where both need a rule, such as how a text wraps, it is one function in a `domain` folder that both call.
- **Look at the file, not only at the screen.** [verify-pdf](.claude/skills/verify-pdf/SKILL.md) is how.
- **What is added is placed on the page as it is shown**, from its top left corner. `viewTransform.ts` alone knows how that lies in the file.
- **What was read off a page is out of date once the page turns.** The document drops it, and it is read again. Do not keep a copy.
- **No page scrolls sideways**, at 360 pixels wide and in both themes.

## Dependencies

- `pdfjs-dist`, `pdf-lib` and `@cantoo/pdf-lib` move one at a time, each as a change of its own, with the recorded exports before and after.
- `pdfjs-dist` keeps a font's bytes only when it is asked to, and changes how from one major version to the next. When edited text stops using the document's own font, look there first.

## Documents

- Every document is reachable from [docs/README.md](docs/README.md) and links back to it on its second line. `pnpm docs:check` holds that, and every link.
- A decision gets a record, an operation a runbook, a change that people will notice a line in [CHANGELOG.rst](CHANGELOG.rst) and, in their words, on the site's changelog.
- **Write down nothing you have not looked up or run.**
- A record and a finished plan keep what was true when they were written. A later one replaces them.

## Commits and releases

The owner commits, pushes and tags, or asks you to. The subject says what changed, the body why.

The version stands in every `package.json`, and [CHANGELOG.rst](CHANGELOG.rst) has its entry with the day. Then a tag `vX.Y.Z` on `main` runs the pipeline: the tests, the image, a sealed copy that the other suites are run against, and only then the deploy. Nothing else deploys. [release](docs/runbooks/release.md) has it job by job.
