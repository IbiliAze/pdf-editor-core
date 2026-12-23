# Eight Mile PDF
Hub: [docs/README.md](docs/README.md)

A PDF editor that runs in your browser, at https://pdf-editor.eightmile.co.uk. It changes text, fills in and makes forms, signs, redacts, comments, moves pages, reads scans and compares two versions. It is free. Downloading what you made needs an account.

**Your document never leaves your browser.** It is opened, edited and written there. The server learns a file's name, its number of pages and its size when you download it, and nothing else about it.

## What it does

| | |
|---|---|
| **Text** | Click a line and rewrite it, or a paragraph and let it wrap again inside its column. The new words are set in the document's own font where that has the letters, and otherwise in one of the same widths. Rotated text works too. |
| **Forms** | Fields can be filled in as they stand. The file stays fillable, or is made flat if you ask. New fields can be put on any page: text, tick boxes, radio buttons, dropdowns, dates and signature boxes. |
| **Redaction** | What you mark is removed. Its page becomes a picture without it, in a new file, so the text of that page can no longer be selected. The same words elsewhere stay until you mark them too. |
| **Signing** | Draw, type or upload a signature. Your browser remembers it for the next time, until you remove it. |
| **Marking up** | Text boxes, pictures, highlights, a pen, shapes, stamps, notes, links and measurements. *Whiteout* covers something and does not remove it. |
| **Comments** | Those that a PDF brings along can be read, answered and resolved, and your own added. They are written as other PDF programs read them. |
| **Pages** | Put them in order, turn, copy, crop or delete them, add blank ones or another PDF, take some out, split by ranges, put several on a sheet or in a booklet. Bookmarks can be changed and added. |
| **The document** | Watermark, page and Bates numbers, header and footer, a password. Protected files open with theirs. What a file says about itself is shown, and can be changed or left out. |
| **Scans** | The words in a scan are recognised, in eight languages, so that they can be found, copied and redacted. |
| **Comparing** | Another version beside this one or over it, with a list of what is different. |
| **Find** | Look through every page and every answer for words, or for email addresses, phone numbers and the like, then highlight or redact what was found. |
| **Downloading** | As a PDF, smaller if you ask, or as pictures, text, Markdown or tables. |
| **Coming back** | The documents you work on are kept in your browser, until you remove them or turn that off. |

### What it does not do

- It covers the old text of a line and draws the new one over it. The old words are still in the file, for whoever looks. Only redaction removes them.
- The cover is one flat colour, so it shows on a gradient or a photo.
- It does not find what it cannot read. A scan has no text before its words are recognised, and some of them will be missed or misread. Nothing finds those for you. Handwriting and ornate letters can reach a little beyond the box that redacts them, so look at the page before you send it.
- Cropping hides what is outside the frame and does not remove it.
- A stamp and a signature are pictures. Neither is a digital signature.
- A download that has to become a new file (another PDF put in, pages left out, a redaction) may not stay fillable.

## Something wrong, or an idea?

[Tell us on GitHub](https://github.com/IbiliAze/pdf-editor-core/issues/new/choose). It needs an account there, and everything in it is public: never attach a PDF that is private. A weakness in security goes to [the address in SECURITY.md](SECURITY.md) and not there.

## Run it yourself

Docker, and [mise](https://mise.jdx.dev) for Node 26.12.1 and pnpm 11.24.0.

```bash
mise install && pnpm install
cp configs/.env.example configs/.env
pnpm packages:build
pnpm db:up && pnpm db:migrate
pnpm api:dev                             # 5011
```

and in more terminals `pnpm client:dev` (5010), `pnpm site:dev` (5012) and `pnpm dev:router`, which puts the three under one address as they are in production. No mail server is needed: the links that would be emailed are printed where the API runs. [local-development](docs/runbooks/local-development.md) has the details, and what to do when it does not start.

## Where things are

| | |
|---|---|
| `apps/client` | the editor, under `/app`: Next.js, Mantine, pdf.js to read and pdf-lib to write |
| `apps/site` | the public pages: Next.js, static |
| `apps/api` | accounts, and the list of what each downloaded: NestJS on Fastify, Postgres through Drizzle |
| `packages/contracts`, `packages/tokens` | every request and answer as a zod schema; the design's values |
| `deploy`, `Dockerfile` | one image with all three, the stack, nginx, a sealed copy to test a release on |

| Read | For |
|---|---|
| [docs/README.md](docs/README.md) | every document there is |
| [ARCHITECTURE.md](ARCHITECTURE.md) | how it is put together |
| [AGENTS.md](AGENTS.md) and [CONTRIBUTING.md](CONTRIBUTING.md) | changing it |
| [SECURITY.md](SECURITY.md) | what keeps it safe, and how to report a problem |
| [CHANGELOG.rst](CHANGELOG.rst) | what changed |

The suites that attack, load and drive a release before it goes out are three repositories of their own, and private ([ADR-0006](docs/adrs/0006-core-is-public-and-what-would-help-an-attacker-is-kept-elsewhere.md)).

## Why it is free

It introduces people to [Eight Mile](https://eightmile.co.uk), which designs websites and builds software. Links to it say where they stood (`utm_campaign`), and that is all the measuring there is: no page has an analytics script. Whoever signs up can ask for news, in a box that starts empty.

The account at the download is a choice of ours and not a lock. The file is made in your browser, so somebody who knows their way about one can always get it.

The code is here to be read. It has no open-source licence.
