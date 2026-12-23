////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, Checkbox, Text, Textarea } from '@mantine/core';
import { memo, useEffect, useMemo, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument, type Rect } from '../../document';
import type { RedactElement } from '../../redaction';
import { editor, fieldsOn, isFormField, kindOf, PanelBody } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { findingsOn } from '../application/findKinds';
import { lookFor, tick, useKinds } from '../application/kindsStore';
import { markForRemoval } from '../application/markForRemoval';
import { lookAt, showMatches, useSearch } from '../application/searchStore';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isUnder, type Finding } from '../domain/finding';
import { KINDS } from '../domain/kinds';
import { wordsOf } from '../domain/ownWords';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { useReadPages } from './useReadPages';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './KindFinder.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { IconRedact } from '../../../components/icons';
import AboutScans from './AboutScans';
////////////////////////////////////////////////////////////////////////////////////////??

const NAMES = new Map<Finding['kind'], string>([...KINDS.map(({ id, one }) => [id, one] as const), ['own', 'Your own words']]);

const show = ({ parts: [{ lineId, start }] }: Finding): void =>
  lookAt(useSearch.getState().matches.findIndex(match => match.lineId === lineId && match.start === start));

/** One of what was found: with a tick, it goes. */
const Row = memo(({ finding, ticked, page }: { finding: Finding; ticked: boolean; page: number }) => (
  <li className={classes.row}>
    <Checkbox
      className={classes.words}
      label={finding.words}
      description={NAMES.get(finding.kind)}
      checked={ticked}
      onChange={event => tick([finding.id], event.currentTarget.checked)}
    />
    <Button size="compact-xs" variant="subtle" color="gray" aria-label={`Page ${page}: show ${finding.words}`} onClick={() => show(finding)}>
      Page {page}
    </Button>
  </li>
));
Row.displayName = 'Row';

/** Everything that is to be found, and what of it is under a redaction already. */
const useFindings = () => {
  const { pages, pageText, formFields, formValues, elements, parts } = useDocument(
    useShallow(s => ({ pages: s.pages, pageText: s.pageText, formFields: s.formFields, formValues: s.formValues, elements: s.elements, parts: s.parts })),
  );
  // By themselves, or every page would be looked through again with every movement of a drag.
  const added = useDocument(useShallow(s => s.elements.filter(isFormField)));
  const { kinds, own, wholeWord } = useKinds(useShallow(s => ({ kinds: s.kinds, own: s.own, wholeWord: s.wholeWord })));

  const all = useMemo(() => {
    const words = wordsOf(own);
    return pages.flatMap(page =>
      findingsOn({ pageId: page.id, text: pageText[page.id], fields: fieldsOn(page, { formFields, parts, elements: added }) }, formValues, {
        words,
        wholeWord,
      }),
    );
  }, [pages, pageText, formFields, parts, added, formValues, own, wholeWord]);

  return useMemo(() => {
    const boxes = new Map<string, { box: Rect; at: number }[]>();
    for (const [at, el] of elements.entries())
      if (el.type === 'redact') boxes.set(el.pageId, [...(boxes.get(el.pageId) ?? []), { box: el as RedactElement, at }]);
    // A field that was put over a redaction is not under it.
    const putAt = new Map(added.map(el => [kindOf(el)?.formField?.(el)?.id, elements.indexOf(el)]));
    const over = ({ pageId, parts: [first] }: Finding): Rect[] =>
      (boxes.get(pageId) ?? []).filter(({ at }) => at > (putAt.get(first.lineId) ?? -1)).map(({ box }) => box);
    const asked = all.filter(({ kind }) => kind === 'own' || kinds.includes(kind));
    const toMark = asked.filter(finding => !isUnder(finding, over(finding)));
    return { all, toMark, marked: asked.length - toMark.length, numbers: new Map(pages.map(({ id }, index) => [id, index + 1])) };
  }, [all, kinds, elements, added, pages]);
};

const counted = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;

/** Finds everything of a kind on every page, shows all of it, and marks what stays ticked for removal. `takesFocus` as in the finder of words. */
export default function KindFinder({ takesFocus }: { takesFocus: boolean }) {
  const { all, toMark, marked, numbers } = useFindings();
  const { kinds, own, wholeWord, leftOut, calls } = useKinds();
  const progress = useReadPages();
  const first = useRef<HTMLInputElement>(null);
  const answered = useRef(takesFocus ? -1 : calls);

  // As it opens, and each time the command asks for it again.
  useEffect(() => {
    if (answered.current === calls) return;
    answered.current = calls;
    first.current?.focus();
  }, [calls]);

  // The layer over the pages shows them, and forgets them when this goes.
  useEffect(
    () =>
      showMatches(
        toMark.flatMap(({ id, parts }) => parts.map(part => ({ ...part, leftOut: leftOut.has(id) }))),
        'kinds',
      ),
    [toMark, leftOut],
  );
  useEffect(() => () => showMatches([], ''), []);

  const ticked = toMark.filter(({ id }) => !leftOut.has(id));

  const says = (): string => {
    if (progress !== null) return `Reading pages… ${Math.round(progress * 100)}%`;
    if (toMark.length) return `${toMark.length} found${marked ? `, and ${marked} marked before` : ''}`;
    if (marked) return `${marked} marked. What is under the boxes is removed from the file you download.`;
    return kinds.length || own.trim() ? 'Nothing like this was found in the text' : 'Choose what to look for';
  };

  const mark = () => {
    markForRemoval(ticked);
    editor.get().notify('success', `${counted(ticked.length, 'place')} marked. Look through every page before you share the file.`);
  };

  return (
    <PanelBody
      foot={
        <>
          <Button
            size="xs"
            variant="default"
            leftSection={<IconRedact size={16} aria-hidden />}
            // Pages that are still to be read may have more of them.
            disabled={!ticked.length || progress !== null}
            title="Mark what is ticked for removal"
            onClick={mark}
          >
            {ticked.length ? `Redact ${ticked.length}` : 'Redact'}
          </Button>
          <Text size="xs" c="var(--pdf-text-2)">
            This can miss some. It does not search pictures, comments, or text you added or changed here. Look through every page yourself.
          </Text>
        </>
      }
    >
      <div role="group" aria-label="Kinds" className={classes.kinds}>
        {KINDS.map(({ id, label, hint }, i) => {
          const count = all.filter(({ kind }) => kind === id).length;
          return (
            <Checkbox
              key={id}
              ref={i === 0 ? first : undefined}
              label={
                <>
                  {label} {count > 0 && <span className={classes.count}>{count}</span>}
                </>
              }
              description={hint}
              checked={kinds.includes(id)}
              onChange={event => lookFor(id, event.currentTarget.checked)}
            />
          );
        })}
      </div>
      <Textarea
        size="xs"
        label="Words of your own"
        description="One on each line: a name, an address, a reference."
        autosize
        minRows={2}
        maxRows={6}
        value={own}
        onChange={event => useKinds.setState({ own: event.currentTarget.value })}
      />
      {own.trim() && (
        <Checkbox label="Whole words only" checked={wholeWord} onChange={event => useKinds.setState({ wholeWord: event.currentTarget.checked })} />
      )}
      <div className={classes.found}>
        <p role="status" className={classes.says}>
          {says()}
        </p>
        {progress === null && <AboutScans />}
        {toMark.length > 0 && (
          <>
            <Checkbox
              label={`${ticked.length} of ${toMark.length} ticked`}
              checked={ticked.length === toMark.length}
              indeterminate={ticked.length > 0 && ticked.length < toMark.length}
              onChange={event =>
                tick(
                  toMark.map(({ id }) => id),
                  event.currentTarget.checked,
                )
              }
            />
            <ul aria-label="What was found" className={classes.list}>
              {toMark.map(finding => (
                <Row key={finding.id} finding={finding} ticked={!leftOut.has(finding.id)} page={numbers.get(finding.pageId) ?? 0} />
              ))}
            </ul>
          </>
        )}
      </div>
    </PanelBody>
  );
}
