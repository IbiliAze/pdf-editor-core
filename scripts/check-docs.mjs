#!/usr/bin/env node
// Checks the documents. docs/README.md says how they are arranged, and this holds them to it:
//
//   1. every document is reachable from the hub, docs/README.md, by following relative links, directly or through an
//      index;
//   2. every document links back to the hub on its second line, `Hub: [docs/README.md](…)`. A skill's lines are counted
//      after its YAML frontmatter;
//   3. every relative link leads to something in this repository. One that leaves it works only on a machine that has the
//      other repository beside this one: name that repository instead;
//   4. CLAUDE.md opens with `@AGENTS.md`, which is how Claude Code comes to read the rules;
//   5. the AGENTS.md of each Next app opens with the block that `next dev` keeps there, as the Next installed in that app
//      writes it today;
//   6. the two context maps in ARCHITECTURE.md, the API's and the editor's, each with its table and its drawing, are
//      ALLOWED_EDGES in that app's boundaries test.
//
// An app that is not there yet is not asked about.
//
// The documents are the root's *.md, and every .md under docs/ and .claude/skills/. A link in a fenced block, a code span
// or an HTML comment is not a link.
//
// Run with: pnpm docs:check. Its own test: node --test scripts/check-docs.test.mjs

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

export const HUB = 'docs/README.md';

const NEXT_APPS = ['apps/client', 'apps/site'];

const MAP = 'ARCHITECTURE.md';
const MAPS = [
  { heading: "## The API's contexts", edges: 'apps/api/src/modules/boundaries.test.ts' },
  { heading: "## The editor's contexts", edges: 'apps/client/src/modules/boundaries.test.ts' },
];

/** Every document under `root`, by its path from there. */
export const listDocs = root => {
  const under = dir => (existsSync(path.join(root, dir)) ? readdirSync(path.join(root, dir), { recursive: true }).map(name => `${dir}/${name}`) : []);
  return [...readdirSync(root), ...under('docs'), ...under('.claude/skills')].filter(name => name.endsWith('.md')).sort();
};

/** Every link in a text, `[words](target)` or `[words]: target`, with the line it is on. */
export const extractLinks = text => {
  const blank = part => part.replace(/[^\n]/g, ' ');
  const prose = text
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/^ *(`{3,}|~{3,}).*\n[\s\S]*?^ *\1/gm, blank)
    .replace(/(`+)[^\n]*?\1/g, blank);
  // A target may hold brackets of its own, as Next's route groups do: `app/(app)/page.tsx`.
  const inline = prose.matchAll(/\]\(((?:[^()\s]|\([^()\s]*\))+)[^)\n]*\)/g);
  const definitions = prose.matchAll(/^ {0,3}\[[^\]\n]+\]: *(\S+)/gm);
  return [...inline, ...definitions].map(({ 1: target, index }) => ({ target, line: prose.slice(0, index).split('\n').length }));
};

/** The path from the root that a link in `doc` leads to, or null for a web address and for a heading of the same page. */
const targetOf = (doc, target) => (/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(target) ? null : path.posix.join(path.posix.dirname(doc), target.replace(/#.*$/, '')));

/** A document's lines, without a skill's frontmatter and the blank lines under it. */
const bodyLines = text => text.replace(/^---\n[\s\S]*?\n---\n\s*/, '').split('\n');

const linksToHub = (doc, text) => {
  const [, target] = /^Hub: \[docs\/README\.md\]\((\S+?)\)/.exec(bodyLines(text)[1] ?? '') ?? [];
  return target !== undefined && targetOf(doc, target) === HUB;
};

/** What Next itself uses to write the block, from the Next installed in the app at `dir`. */
const nextAgentFiles = dir => createRequire(path.join(dir, 'package.json'))('next/dist/server/lib/generate-agent-files.js');

const nextBlockProblems = (root, app, agentFilesOf) => {
  const file = `${app}/AGENTS.md`;
  const dir = path.join(root, app);
  let next;
  try {
    next = agentFilesOf(dir);
  } catch {
    return [`${file}: there is no Next in ${app} to ask what its block says; run pnpm install`];
  }
  const text = existsSync(path.join(root, file)) ? readFileSync(path.join(root, file), 'utf8') : '';
  if (!text.startsWith(next.AGENT_RULES_START_MARKER)) return [`${file}:1: the block that next dev writes must open the file`];
  return next.hasCurrentAgentRules(dir) ? [] : [`${file}: the block is not the one this Next writes; run next dev in ${app} once`];
};

/** `{ usage: 'identity', … }`: each context, and in one spelling what it may depend on. */
const edgeMap = pairs => {
  const map = {};
  for (const [from, to] of pairs) map[from] = [...(map[from] ?? []), ...to].sort();
  return Object.fromEntries(Object.entries(map).map(([from, to]) => [from, to.join(', ') || 'nothing']));
};

const contextMapProblems = (root, { heading, edges: file }) => {
  if (!existsSync(path.join(root, file))) return [];
  const read = name => (existsSync(path.join(root, name)) ? readFileSync(path.join(root, name), 'utf8') : '');
  const names = (text, pattern) => [...text.matchAll(pattern)].map(([, name]) => name);
  const [, edges = ''] = /const ALLOWED_EDGES[^{]*\{([\s\S]*?)\n\};/.exec(read(file)) ?? [];
  const allowed = edgeMap([...edges.matchAll(/^\s*(\w+): \[(.*)\]/gm)].map(([, from, to]) => [from, names(to, /'(\w+)'/g)]));
  const contexts = Object.keys(allowed);
  if (contexts.length === 0) return [`${file}: no ALLOWED_EDGES to compare ${MAP} with`];

  const [, section = ''] = read(MAP).split(new RegExp(`^${heading}$`, 'm'));
  const [text] = section.split(/^## /m);
  const table = edgeMap([...text.matchAll(/^\| `(\w+)` \|.*\|([^|]*)\|$/gm)].map(([, from, to]) => [from, names(to, /`(\w+)`/g)]));
  // The drawing has one arrow on a line, and names a context that depends on nothing only as the end of one.
  const drawing = edgeMap([...contexts.map(from => [from, []]), ...[...text.matchAll(/^\s*(\w+) --> (\w+)$/gm)].map(([, from, to]) => [from, [to]])]);

  return Object.entries({ table, drawing }).flatMap(([part, map]) =>
    [...new Set([...contexts, ...Object.keys(map)])]
      .filter(name => map[name] !== allowed[name])
      .map(name => `${MAP}, ${heading.slice(3)}: the ${part} says ${name} depends on ${map[name] ?? '(not there)'}; ALLOWED_EDGES says ${allowed[name] ?? '(not there)'}`),
  );
};

/** Runs every check against the repository at `root`: its documents, and a line for each problem. */
export const checkDocs = (root, { agentFilesOf = nextAgentFiles } = {}) => {
  const docs = listDocs(root);
  if (!docs.includes(HUB)) return { docs, problems: [`${HUB}: the hub is missing`] };
  const texts = new Map(docs.map(doc => [doc, readFileSync(path.join(root, doc), 'utf8')]));
  const problems = [];

  const leadsTo = new Map();
  for (const [doc, text] of texts) {
    const links = extractLinks(text).map(link => ({ ...link, file: targetOf(doc, link.target) }));
    leadsTo.set(doc, links.map(({ file }) => file).filter(file => texts.has(file)));
    for (const { target, line, file } of links) {
      if (file?.startsWith('..')) problems.push(`${doc}:${line}: ${target} leaves this repository; name the other one instead`);
      else if (file !== null && !existsSync(path.join(root, file))) problems.push(`${doc}:${line}: broken link ${target}`);
    }
  }

  const reached = new Set([HUB]);
  // A Set hands out what is added to it while it is walked.
  for (const doc of reached) for (const next of leadsTo.get(doc)) reached.add(next);
  problems.push(...docs.filter(doc => !reached.has(doc)).map(doc => `${doc}: not reachable from ${HUB}`));

  for (const doc of docs.filter(name => name !== HUB)) {
    if (!linksToHub(doc, texts.get(doc))) problems.push(`${doc}:2: the second line must be "Hub: [docs/README.md](<relative path>)"`);
  }
  if (texts.has('CLAUDE.md') && !texts.get('CLAUDE.md').startsWith('@AGENTS.md\n')) problems.push('CLAUDE.md:1: the first line must be @AGENTS.md');

  const apps = NEXT_APPS.filter(app => existsSync(path.join(root, app, 'package.json')));
  problems.push(...apps.flatMap(app => nextBlockProblems(root, app, agentFilesOf)), ...MAPS.flatMap(map => contextMapProblems(root, map)));
  return { docs, problems };
};

if (import.meta.main) {
  const { docs, problems } = checkDocs(path.resolve(import.meta.dirname, '..'));
  if (problems.length > 0) {
    console.error(`docs:check: ${docs.length} documents, ${problems.length} ${problems.length === 1 ? 'problem' : 'problems'}`);
    for (const problem of problems) console.error(`  ${problem}`);
    process.exitCode = 1;
  } else {
    console.log(`docs:check: ${docs.length} documents, no problems`);
  }
}
