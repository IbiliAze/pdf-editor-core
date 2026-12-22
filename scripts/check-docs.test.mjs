// The documents' checker, against this repository and against small ones that each break one of its rules.
//
// Run with: node --test scripts/check-docs.test.mjs

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { HUB, checkDocs, extractLinks, listDocs } from './check-docs.mjs';

const MARKER = '<!-- BEGIN:nextjs-agent-rules -->';
/** Next as it is asked: whether the block in an app's AGENTS.md is the one it writes. */
const next = current => () => ({ AGENT_RULES_START_MARKER: MARKER, hasCurrentAgentRules: () => current });

it("finds nothing wrong with this repository's own documents", () => {
  const { docs, problems } = checkDocs(path.resolve(import.meta.dirname, '..'));
  assert.deepEqual(problems, []);
  for (const doc of [HUB, 'AGENTS.md', 'docs/adrs/README.md', 'docs/runbooks/README.md', '.claude/skills/verify-pdf/SKILL.md']) assert.ok(docs.includes(doc), doc);
});

describe('extractLinks', () => {
  it('finds links in a line and links defined below, each with its line', () => {
    assert.deepEqual(extractLinks('# T\nSee [a](a.md) and [b](b.md#part "title").\n\n[ref]: docs/ref.md\n'), [
      { target: 'a.md', line: 2 },
      { target: 'b.md#part', line: 2 },
      { target: 'docs/ref.md', line: 4 },
    ]);
  });

  it("keeps the brackets of a target, as in Next's route groups", () => {
    assert.deepEqual(extractLinks('[page](app/(app)/page.tsx)'), [{ target: 'app/(app)/page.tsx', line: 1 }]);
  });

  it('takes no link from a fenced block, a code span or a comment', () => {
    const text = ['```md', '[x](fenced.md)', '```', 'Write `[y](span.md)` or ``[`z`](span.md)``.', '<!-- [w](comment.md)', '-->', '- a list', '  ~~~', '  [v](tilde.md)', '  ~~~', '[ok](ok.md)'];
    assert.deepEqual(extractLinks(text.join('\n')), [{ target: 'ok.md', line: 11 }]);
  });
});

describe('a repository', () => {
  const made = [];
  afterEach(() => {
    for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  const SOUND = {
    'docs/README.md': '# docs\n\n[rules](../AGENTS.md) [notes](../CLAUDE.md) [map](../ARCHITECTURE.md) [records](adrs/README.md) [skill](../.claude/skills/x/SKILL.md)\n',
    'docs/adrs/README.md': '# Records\nHub: [docs/README.md](../README.md)\n\n[0001](0001-x.md)\n',
    'docs/adrs/0001-x.md': '# ADR-0001\nHub: [docs/README.md](../README.md)\n',
    '.claude/skills/x/SKILL.md': '---\nname: x\n---\n\n# X\nHub: [docs/README.md](../../../docs/README.md)\n',
    'AGENTS.md': '# Rules\nHub: [docs/README.md](docs/README.md)\n',
    'CLAUDE.md': '@AGENTS.md\nHub: [docs/README.md](docs/README.md)\n',
    'ARCHITECTURE.md': [
      '# Map\nHub: [docs/README.md](docs/README.md)\n\n## The API\'s contexts\n',
      '```mermaid\nflowchart LR\n  usage --> identity\n  admin --> identity\n  admin --> usage\n```\n',
      '| Context | Owns | May depend on |\n|---|---|---|\n| `identity` | `users` | nothing |\n| `usage` | `usage_records` | `identity` |\n| `admin` | no table | `identity`, `usage` |\n',
      '## Next\n\n| `not_a_context` | | `identity` |\n',
    ].join('\n'),
    'apps/api/src/modules/boundaries.test.ts': "const ALLOWED_EDGES: Record<string, readonly string[]> = {\n  identity: [],\n  // Why.\n  usage: ['identity'],\n  admin: ['identity', 'usage'],\n};\n",
    'apps/client/package.json': '{}',
    'apps/client/AGENTS.md': `${MARKER}\nblock\n`,
    'apps/site/package.json': '{}',
    'apps/site/AGENTS.md': `${MARKER}\nblock\n`,
  };

  /** A sound repository with these files in place of its own, null for one that is not there. */
  const repository = (changes = {}) => {
    const root = mkdtempSync(path.join(tmpdir(), 'check-docs-'));
    made.push(root);
    for (const [file, text] of Object.entries({ ...SOUND, ...changes })) {
      if (text === null) continue;
      mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
      writeFileSync(path.join(root, file), text);
    }
    return root;
  };
  const problemsOf = (changes, options = {}) => checkDocs(repository(changes), { agentFilesOf: next(true), ...options }).problems;

  it('is sound when every rule is kept, whatever its other files hold', () => {
    assert.deepEqual(problemsOf({ 'apps/api/README.md': '# Not a document\n' }), []);
    assert.deepEqual(listDocs(repository()), ['.claude/skills/x/SKILL.md', 'AGENTS.md', 'ARCHITECTURE.md', 'CLAUDE.md', 'docs/README.md', 'docs/adrs/0001-x.md', 'docs/adrs/README.md']);
  });

  it('needs its hub', () => {
    assert.deepEqual(problemsOf({ 'docs/README.md': null }), ['docs/README.md: the hub is missing']);
  });

  it('is told of a document that the hub does not lead to', () => {
    assert.deepEqual(problemsOf({ 'docs/orphan.md': '# Orphan\nHub: [docs/README.md](README.md)\n' }), ['docs/orphan.md: not reachable from docs/README.md']);
  });

  it('is told of a document with no way back to the hub on its second line', () => {
    const line = 'the second line must be "Hub: [docs/README.md](<relative path>)"';
    assert.deepEqual(
      problemsOf({
        'docs/adrs/0001-x.md': '# ADR-0001\n\nHub: [docs/README.md](../README.md)\n',
        'docs/adrs/README.md': '# Records\nHub: [docs/README.md](README.md)\n\n[0001](0001-x.md)\n',
        '.claude/skills/x/SKILL.md': '---\nname: x\n---\n\n# X\nWhat it is for.\n',
      }),
      ['.claude/skills/x/SKILL.md', 'docs/adrs/0001-x.md', 'docs/adrs/README.md'].map(doc => `${doc}:2: ${line}`),
    );
  });

  it('is told of a link to nothing, and of one that leaves it', () => {
    const text = '# ADR-0001\nHub: [docs/README.md](../README.md)\n\n[gone](missing.md#part) [web](https://example.com) [here](#top) [folder](../adrs)\n[other](../../../other/README.md)\n';
    assert.deepEqual(problemsOf({ 'docs/adrs/0001-x.md': text }), [
      'docs/adrs/0001-x.md:4: broken link missing.md#part',
      'docs/adrs/0001-x.md:5: ../../../other/README.md leaves this repository; name the other one instead',
    ]);
  });

  it('is told when Claude Code would not be given the rules', () => {
    assert.deepEqual(problemsOf({ 'CLAUDE.md': '# Notes\nHub: [docs/README.md](docs/README.md)\n' }), ['CLAUDE.md:1: the first line must be @AGENTS.md']);
  });

  it("is told of a Next app whose AGENTS.md is not as that app's Next writes it", () => {
    assert.deepEqual(problemsOf({ 'apps/site/AGENTS.md': `# Site\n${MARKER}\n`, 'apps/client/AGENTS.md': null }), [
      'apps/client/AGENTS.md:1: the block that next dev writes must open the file',
      'apps/site/AGENTS.md:1: the block that next dev writes must open the file',
    ]);
    assert.deepEqual(problemsOf({ 'apps/site/AGENTS.md': `# Site\n${MARKER}\n` }, { agentFilesOf: next(false) }), [
      'apps/client/AGENTS.md: the block is not the one this Next writes; run next dev in apps/client once',
      'apps/site/AGENTS.md:1: the block that next dev writes must open the file',
    ]);
    // The real way to ask, in a repository with no Next in it.
    assert.deepEqual(checkDocs(repository()).problems, [
      'apps/client/AGENTS.md: there is no Next in apps/client to ask what its block says; run pnpm install',
      'apps/site/AGENTS.md: there is no Next in apps/site to ask what its block says; run pnpm install',
    ]);
  });

  it('is told where the context map and the code differ, in the table and in the drawing', () => {
    const map = SOUND['ARCHITECTURE.md'];
    assert.deepEqual(problemsOf({ 'ARCHITECTURE.md': map.replace('| `identity`, `usage` |', '| `identity` |').replace('| `usage` | `usage_records` | `identity` |\n', '') }), [
      "ARCHITECTURE.md, The API's contexts: the table says usage depends on (not there); ALLOWED_EDGES says identity",
      "ARCHITECTURE.md, The API's contexts: the table says admin depends on identity; ALLOWED_EDGES says identity, usage",
    ]);
    assert.deepEqual(problemsOf({ 'ARCHITECTURE.md': map.replace('  admin --> usage\n', '  identity --> usage\n  billing --> usage\n') }), [
      "ARCHITECTURE.md, The API's contexts: the drawing says identity depends on usage; ALLOWED_EDGES says nothing",
      "ARCHITECTURE.md, The API's contexts: the drawing says admin depends on identity; ALLOWED_EDGES says identity, usage",
      "ARCHITECTURE.md, The API's contexts: the drawing says billing depends on usage; ALLOWED_EDGES says (not there)",
    ]);
    assert.equal(problemsOf({ 'ARCHITECTURE.md': map.replace("## The API's contexts", '## Something else') }).length, 5);
    assert.deepEqual(problemsOf({ 'apps/api/src/modules/boundaries.test.ts': '// Nothing.\n' }), ['apps/api/src/modules/boundaries.test.ts: no ALLOWED_EDGES to compare ARCHITECTURE.md with']);
  });

  it('compares the editor with a map of its own', () => {
    const edges = "const ALLOWED_EDGES: Record<string, readonly string[]> = {\n  document: [],\n  pages: ['document'],\n};\n";
    const map = `${SOUND['ARCHITECTURE.md']}\n## The editor's contexts\n\n  pages --> document\n\n| Context | Holds | May depend on |\n|---|---|---|\n| \`document\` | the pages | nothing |\n| \`pages\` | their order | \`document\` |\n`;
    assert.deepEqual(problemsOf({ 'apps/client/src/modules/boundaries.test.ts': edges, 'ARCHITECTURE.md': map }), []);
    assert.deepEqual(problemsOf({ 'apps/client/src/modules/boundaries.test.ts': edges }).length, 3);
  });

  it('asks nothing of an app that is not there yet', () => {
    assert.deepEqual(problemsOf({ 'apps/api/src/modules/boundaries.test.ts': null, 'apps/client/package.json': null, 'apps/client/AGENTS.md': null, 'apps/site/package.json': null, 'apps/site/AGENTS.md': null }), []);
  });
});
