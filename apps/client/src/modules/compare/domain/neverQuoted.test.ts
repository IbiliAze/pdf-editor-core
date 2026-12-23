////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { describe, expect, it } from 'vitest';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { finish } from '../../../test/comparing';
import { dice, redactedVersions, SECRET } from '../../../test/redactedVersions';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { tellApart, type Signs } from './apart';
import type { Note } from './change';
import { asText, inWords } from './inWords';
import { pairPages } from './pairing';
import type { Seen, Sign } from './picture';
import { tellPicture, wordsOfPair } from './pictureChanges';
import { findText } from './textChanges';
import type { PageRead } from './word';
import { gathered, tellWords, type Unnamed } from './wordChanges';
////////////////////////////////////////////////////////////////////////////////////////??

const LAYOUTS = [
  ['rows', {}],
  ['two columns', { columns: 2 }],
  ['Hebrew', { isFromRight: true }],
  ['two columns of Hebrew', { columns: 2, isFromRight: true }],
  ['a table', { isTable: true }],
] as const;
/** More of them can be asked for by hand, and thousands were. */
const { VERSIONS, FROM } = process.env;
/** Failed once: a foot on a page without another, where the open document has its own foot redacted. */
const FAILED = [3_102_423];
const SEEDS = [...(VERSIONS ? [] : FAILED), ...Array.from({ length: Number(VERSIONS ?? 25) }, (_, i) => i + 1 + Number(FROM ?? 0))];
const LONG = VERSIONS ? 600_000 : undefined;

const LOOKS: Seen[] = ['colour', 'ground', 'drawn', 'lined', 'unlined', null, null, null, null, null];
const SIGN: Sign = { ground: [255, 255, 255], ink: [-40, -40, -40], most: 255, area: 500, full: 0.6, isLong: true };
const SIGNS: Sign[] = [SIGN, SIGN, SIGN, { ...SIGN, ink: [0, -40, -40] }, { ...SIGN, ground: [255, 240, 120] }];
/** What was put in has words that stand nowhere else. */
const NEW = /^(new|חדש)\d$|(en|ש)\d$/;
const NOTES: Note['kind'][] = ['no-text', 'garbled', 'unlike', 'undrawn', 'run-on'];

/** All that is said of two documents, also of the looks of their words, which are made up here. */
const compared = (a: PageRead[], b: PageRead[], seed: number) => {
  const roll = dice(seed);
  const pairs = finish(pairPages(a, b));
  const found = finish(findText(a, b, pairs));
  const said = finish(tellWords(found, pairs, a, b));
  const pictures = pairs.flatMap((pair, row): Unnamed[] => {
    if (pair.a === null || pair.b === null) return [];
    const words = wordsOfPair(found, pair.a, pair.b, rect => rect);
    const picture = { spots: [], words: words.words.map(() => LOOKS[roll(LOOKS.length)]), signs: [], isUnlike: false };
    return tellPicture(said.found, words, picture, { row, a: { page: pair.a, ...a[pair.a] }, b: { page: pair.b }, back: rect => rect });
  });
  const signs: Signs = { a: new Map(), b: new Map() };
  for (const side of ['a', 'b'] as const) for (const i of found[side].words.keys()) signs[side].set(i, [SIGNS[roll(SIGNS.length)]]);
  const { looks } = finish(tellApart(said.found, signs, pairs, a, []));
  const changes = gathered([...said.changes, ...pictures, ...looks]).map((change, i) => ({ ...change, id: `${i}` }));
  const notes = pairs.flatMap((_, row) => NOTES.map((kind): Note => ({ row, kind, side: 'a' })));
  const lists = (['a', 'b'] as const).map(later => asText(inWords({ pairs, changes, notes, later }), { earlier: 'one', later: 'other', missing: [] }));
  return { pairs, found, said, changes, lists };
};

describe('whatever was redacted, and whatever else was done to a document', () => {
  it.each(LAYOUTS)(
    'gives away no word that is under a redaction, in %s',
    (name, layout) => {
      const wrong: string[] = [];
      for (const seed of SEEDS) {
        const { a, b, done } = redactedVersions(seed, layout);
        const { said, changes, lists } = compared(a, b, seed);
        const parts = changes.flatMap(change => [change.a?.text, change.b?.text, change.around, change.line, change.spot]);
        // Nor could anything that is said later: it is no longer in what is kept of the two.
        const kept = [said.found.a, said.found.b].flatMap(({ words }) => words.flatMap(({ text, key }) => [text, key]));
        const lines = [...lists.flatMap(list => list.split('\n')), ...parts, ...kept].filter(line => line && SECRET.test(line)) as string[];
        if (lines.length) wrong.push(`version ${seed} in ${name} (${done.join(', ')}): ${[...new Set(lines)].map(line => line.slice(0, 200)).join('\n   ')}`);
      }
      if (VERSIONS && wrong.length) console.log(wrong.length, wrong.slice(0, 12).join('\n'));
      expect(wrong).toEqual([]);
    },
    LONG,
  );

  it.each(LAYOUTS)(
    'is no excuse for not telling what was changed elsewhere, in %s',
    (name, layout) => {
      const wrong: string[] = [];
      for (const seed of SEEDS) {
        const { a, b, done } = redactedVersions(seed, { ...layout, isApart: true });
        const { pairs, found, said } = compared(a, b, seed);
        const told = { a: new Set<number>(), b: new Set<number>() };
        for (const { kind, a: own, words } of said.changes)
          if (kind === 'words' || own?.text) for (const side of ['a', 'b'] as const) for (const i of words?.[side] ?? []) told[side].add(i);
        for (const [side, others] of [['a', found.ofA] as const, ['b', found.ofB] as const])
          for (const [i, other] of others.entries())
            if (
              other < 0 &&
              NEW.test(found[side].words[i].text) &&
              !told[side].has(i) &&
              !said.alone.has(pairs.findIndex(pair => pair[side] === found[side].pages[i]))
            )
              wrong.push(`version ${seed} in ${name} (${done.join(', ')}): ${side} ${found[side].words[i].text}`);
      }
      if (VERSIONS && wrong.length) console.log(wrong.length, wrong.slice(0, 12).join('\n'));
      expect(wrong).toEqual([]);
    },
    LONG,
  );

  it.each(LAYOUTS)(
    'says the same whether what is under it is the same or not, in %s',
    (name, layout) => {
      const wrong: string[] = [];
      for (const seed of SEEDS) {
        const { a, b, bare, done } = redactedVersions(seed, { ...layout, isOnlySecrets: true });
        const [changed, same] = [b, bare].map(other => {
          const pairs = finish(pairPages(a, other));
          const { changes } = finish(tellWords(finish(findText(a, other, pairs)), pairs, a, other));
          return asText(inWords({ pairs, changes: changes.map((change, i) => ({ ...change, id: `${i}` })), notes: [], later: 'a' }), {
            earlier: '',
            later: '',
            missing: [],
          });
        });
        if (changed !== same)
          wrong.push(
            `version ${seed} in ${name} (${done.join(', ')}): ${changed
              .split('\n')
              .filter(line => !same.includes(line))
              .join('\n   ')}`,
          );
      }
      if (VERSIONS && wrong.length) console.log(wrong.length, wrong.slice(0, 12).join('\n'));
      expect(wrong).toEqual([]);
    },
    LONG,
  );
});
