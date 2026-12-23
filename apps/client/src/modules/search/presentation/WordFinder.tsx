////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ActionIcon, Button, Checkbox, Text, TextInput } from '@mantine/core';
import { IconChevronDown, IconChevronUp, IconSearch } from '@eightmile/icons/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
import { highlightRect } from '../../markup';
import { redactRect } from '../../redaction';
import { addElements, editor, fieldsOn, isFormField, PanelBody } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { findInFields, findInLines } from '../application/find';
import { lookAt, showMatches, useSearch } from '../application/searchStore';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Match } from '../domain/match';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { useReadPages } from './useReadPages';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './SearchPanel.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { IconHighlighter, IconRedact } from '../../../components/icons';
import AboutScans from './AboutScans';
////////////////////////////////////////////////////////////////////////////////////////??

/** What is said when some of what was found is nowhere to be seen. */
const aboutHidden = (hidden: number, all: number): string => {
  const them = hidden === 1 ? 'it' : 'them';
  if (hidden === all) return `${all === 1 ? 'This one is' : 'All of these are'} hidden in the document. “Redact all” marks ${them} for removal.`;
  return `${hidden} of these ${hidden === 1 ? 'is' : 'are'} hidden in the document. “Highlight all” leaves ${them} out, and “Redact all” marks ${them} as well.`;
};

/** Finds words on every page, and marks or removes all of them at once. `takesFocus` when it opens, and not when somebody only came past it. */
export default function WordFinder({ takesFocus }: { takesFocus: boolean }) {
  const pages = useDocument(s => s.pages);
  const pageText = useDocument(s => s.pageText);
  const formFields = useDocument(s => s.formFields);
  const parts = useDocument(s => s.parts);
  const added = useDocument(useShallow(s => s.elements.filter(isFormField)));
  const formValues = useDocument(s => s.formValues);
  const index = useSearch(s => s.index);
  const calls = useSearch(s => s.calls);

  const [query, setQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const progress = useReadPages();
  const scanning = progress !== null;
  const field = useRef<HTMLInputElement>(null);
  const asked = useRef(takesFocus ? -1 : calls);

  // As it opens, and each time the shortcut asks for it again.
  useEffect(() => {
    if (asked.current === calls) return;
    asked.current = calls;
    field.current?.focus();
    field.current?.select();
  }, [calls]);

  const matches: Match[] = useMemo(() => {
    if (!query.trim()) return [];
    const how = { caseSensitive, wholeWord };
    return pages.flatMap(page => [
      ...findInLines(pageText[page.id]?.lines ?? [], query, how),
      ...findInFields(fieldsOn(page, { formFields, parts, elements: added }), formValues, query, how),
    ]);
  }, [query, pages, pageText, formFields, parts, added, formValues, caseSensitive, wholeWord]);

  const seen = matches.filter(({ isHidden }) => !isHidden);

  // The layer over the pages shows them, and forgets them when the panel goes.
  useEffect(() => showMatches(matches, JSON.stringify([query, caseSensitive, wholeWord])), [matches]);
  useEffect(() => () => showMatches([], ''), []);

  const go = useCallback(
    (delta: number) => {
      if (!matches.length) return;
      lookAt((index + delta + matches.length) % matches.length);
    },
    [index, matches],
  );

  const found = (): string => {
    if (progress !== null) return `Reading pages… ${Math.round(progress * 100)}%`;
    if (!query.trim()) return `Looks through ${pages.length} page${pages.length === 1 ? '' : 's'}`;
    return matches.length ? `${index + 1} of ${matches.length}` : 'No matches';
  };

  return (
    <PanelBody>
      <TextInput
        ref={field}
        size="xs"
        type="search"
        aria-label="Find in document"
        placeholder="Find in document"
        leftSection={<IconSearch size={16} aria-hidden />}
        value={query}
        onChange={event => setQuery(event.currentTarget.value)}
        onKeyDown={event => {
          if (event.key === 'Enter') go(event.shiftKey ? -1 : 1);
          if (event.key === 'Escape') editor.get().openPanel(null);
        }}
      />
      <div className={classes.row}>
        <span role="status" className={classes.found}>
          {found()}
        </span>
        <ActionIcon aria-label="Previous match" title="Previous match" disabled={!matches.length} onClick={() => go(-1)}>
          <IconChevronUp size={18} aria-hidden />
        </ActionIcon>
        <ActionIcon aria-label="Next match" title="Next match" disabled={!matches.length} onClick={() => go(1)}>
          <IconChevronDown size={18} aria-hidden />
        </ActionIcon>
      </div>
      <div className={classes.options}>
        <Checkbox label="Match case" checked={caseSensitive} onChange={event => setCaseSensitive(event.currentTarget.checked)} />
        <Checkbox label="Whole word" checked={wholeWord} onChange={event => setWholeWord(event.currentTarget.checked)} />
      </div>
      <div className={classes.all}>
        <Button
          size="xs"
          variant="default"
          leftSection={<IconHighlighter size={16} aria-hidden />}
          disabled={!seen.length}
          title="Add a highlight over every match"
          onClick={() => addElements(seen.map(m => highlightRect(m.pageId, m.rect)))}
        >
          Highlight all
        </Button>
        <Button
          size="xs"
          variant="default"
          leftSection={<IconRedact size={16} aria-hidden />}
          // Pages that are still to be read may have more of them, and none may be left behind.
          disabled={!matches.length || scanning}
          title="Mark every match for removal"
          onClick={() => addElements(matches.map(m => redactRect(m.pageId, m.cover)))}
        >
          Redact all
        </Button>
      </div>
      {seen.length < matches.length && (
        <Text size="xs" c="var(--pdf-text-2)">
          {aboutHidden(matches.length - seen.length, matches.length)}
        </Text>
      )}
      {query.trim() && !scanning && <AboutScans />}
      {matches.length > 0 && (
        <Text size="xs" c="var(--pdf-text-2)">
          Pictures, and text you added or changed here, are not searched. Words that go on in the next line are found under “By kind”, as words of your own.
        </Text>
      )}
    </PanelBody>
  );
}
