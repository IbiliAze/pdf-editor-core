////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, NativeSelect, SegmentedControl, Text } from '@mantine/core';
import { IconMessage } from '@eightmile/icons/dynamic';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
import { giveName, NameField, useCommentName } from '../../markup';
import { editor, PanelBody, runCommand, useEditor, useNarrow } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { readAllComments, selectedKey, useConversations, useRedactions, useReview } from '../application/comments';
import { isNew, useStrayDrafts } from '../application/drafts';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isShown, peopleIn, type Conversation, type Shown } from '../domain/threads';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './comments.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import CommentCard, { type Refocus } from './CommentCard';
import StrayDrafts from './StrayDrafts';
////////////////////////////////////////////////////////////////////////////////////////??

/** So many are shown at once, and as many more each time that somebody asks. A file may have thousands. */
const AT_ONCE = 100;

const SHOWN: { value: Shown; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'resolved', label: 'Resolved' },
];

const counted = (n: number): string => (n === 1 ? '1 comment' : `${n} comments`);

/** A name of nobody would be no choice, and somebody may be called anything. */
const PERSON = 'of:';

const Filters = ({ people }: { people: readonly string[] }) => {
  const shown = useReview(s => s.shown);
  const person = useReview(s => s.person);
  return (
    <div className={classes.filters}>
      <SegmentedControl
        fullWidth
        size="xs"
        aria-label="Which comments"
        data={SHOWN}
        value={shown}
        onChange={value => useReview.setState({ shown: value as Shown })}
      />
      {(people.length > 1 || person !== null) && (
        <NativeSelect
          size="xs"
          aria-label="From whom"
          data={[{ value: '', label: 'From everybody' }, ...people.map(name => ({ value: `${PERSON}${name}`, label: name || 'Without a name' }))]}
          value={person === null ? '' : `${PERSON}${person}`}
          onChange={({ currentTarget: { value } }) => useReview.setState({ person: value ? value.slice(PERSON.length) : null })}
        />
      )}
    </div>
  );
};

/** Whom comments are signed by, and where that can be changed. */
const Signature = () => {
  const name = useCommentName();
  const field = useRef<HTMLInputElement>(null);
  const change = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (isOpen) field.current?.focus();
    else if (wasOpen.current) change.current?.focus();
    wasOpen.current = isOpen;
  }, [isOpen]);

  const save = () => {
    giveName(field.current?.value ?? '');
    setIsOpen(false);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
    event.preventDefault();
    // Escape would close the sheet on a phone as well.
    event.stopPropagation();
    if (event.key === 'Enter') save();
    else setIsOpen(false);
  };

  if (isOpen) {
    return (
      <div className={classes.composer}>
        <NameField field={field} defaultValue={name ?? ''} onKeyDown={onKeyDown} />
        <div className={classes.buttons}>
          <Button size="xs" variant="default" onClick={save}>
            Save
          </Button>
          <Button size="xs" variant="default" onClick={() => setIsOpen(false)}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className={classes.signature}>
      <span>{name ? `You sign as ${name}` : 'You sign without a name'}</span>
      <Button ref={change} size="compact-xs" variant="default" onClick={() => setIsOpen(true)}>
        {name ? 'Change' : 'Give a name'}
      </Button>
    </div>
  );
};

interface PageProps {
  number: number;
  list: readonly Conversation[];
  isPictured: boolean;
  covered: ReadonlySet<number>;
  chosen: string | null;
  keys: readonly string[];
  refocus: Refocus;
}

const PageOfComments = ({ number, list, isPictured, covered, chosen, keys, refocus }: PageProps) => {
  const drafts = useReview(s => s.drafts);
  return (
    <section aria-label={`Page ${number}`}>
      <h3 className={classes.page}>Page {number}</h3>
      {isPictured && list.some(({ isFromFile }) => isFromFile) && (
        <Text size="xs" c="dimmed" mb={6}>
          Something is redacted here, so the comments that came with this page will not be in the download, nor what you say to them.
        </Text>
      )}
      <ul className={classes.list}>
        {list.map(conversation => {
          const at = keys.indexOf(conversation.key);
          return (
            <CommentCard
              key={`${conversation.pageId} ${conversation.key}`}
              conversation={conversation}
              pageNumber={number}
              isChosen={conversation.key === chosen}
              isCovered={conversation.elementId !== undefined && covered.has(conversation.elementId)}
              drafts={drafts}
              next={keys[at + 1] ?? keys[at - 1]}
              refocus={refocus}
            />
          );
        })}
      </ul>
    </section>
  );
};

const Nothing = ({ count, isReading }: { count: number; isReading: boolean }) => {
  if (isReading) return null;
  return (
    <Text size="sm" c="dimmed">
      {count
        ? 'None of the comments fits what you chose above.'
        : 'There are no comments yet. Put down a note, or highlight words and press Comment beside them.'}
    </Text>
  );
};

/** What was said about the document, page by page: gone to, answered, resolved and changed here. */
export default function CommentsPanel() {
  const all = useConversations();
  const pages = useDocument(s => s.pages);
  const redactions = useRedactions();
  const strays = useStrayDrafts(all);
  const selectedIds = useEditor(s => s.selectedIds);
  const { shown, person, chosen, isReading, wantsFocus, drafts } = useReview();
  const [limit, setLimit] = useState(AT_ONCE);
  const isNarrow = useNarrow();
  const root = useRef<HTMLDivElement>(null);
  const focusNext = useRef<{ key: string; part: string } | null>(null);

  useEffect(() => void readAllComments(), [pages]);

  // What is pressed on its page is found here.
  useEffect(() => {
    const key = selectedKey();
    if (key) useReview.setState({ chosen: key });
  }, [selectedIds]);

  // What is being typed is posted with a download, so its comment is never out of sight, and never goes from under somebody's hands.
  const unfinished = useMemo(() => {
    const isBusy = (conversation: Conversation): boolean =>
      drafts.some(draft => draft.key === conversation.key && (draft.key === chosen || isNew(conversation, draft)));
    return new Set(drafts.length ? all.filter(isBusy).map(({ key }) => key) : []);
  }, [all, drafts, chosen]);
  const list = useMemo(
    () => all.filter(conversation => unfinished.has(conversation.key) || isShown(conversation, shown, person)),
    [all, shown, person, unfinished],
  );
  const people = useMemo(() => peopleIn(all), [all]);
  const at = list.findLastIndex(({ key }) => key === chosen || unfinished.has(key));
  const seen = list.slice(0, Math.max(limit, Math.ceil((at + 1) / AT_ONCE) * AT_ONCE));
  const keys = seen.map(({ key }) => key);
  const byPage = new Map<string, Conversation[]>();
  for (const conversation of seen) byPage.set(conversation.pageId, [...(byPage.get(conversation.pageId) ?? []), conversation]);
  const refocus = useCallback<Refocus>((key, part) => {
    focusNext.current = { key, part };
  }, []);

  const cardOf = (key: string) => root.current?.querySelector<HTMLElement>(`[data-comment="${CSS.escape(key)}"]`);

  useEffect(() => {
    const card = chosen ? cardOf(chosen) : null;
    card?.scrollIntoView({ block: 'nearest' });
    if (!wantsFocus) return;
    useReview.setState({ wantsFocus: false });
    (card?.querySelector<HTMLElement>('[data-part="go"]') ?? root.current)?.focus({ preventScroll: true });
  }, [chosen, wantsFocus]);

  // Whoever works with the keyboard stays where they were.
  useLayoutEffect(() => {
    const { current } = focusNext;
    focusNext.current = null;
    if (!current) return;
    const card = cardOf(current.key);
    const part = card?.querySelector<HTMLElement>(`[data-part="${current.part}"]`) ?? card?.querySelector<HTMLElement>('[data-part="go"]');
    // The last one that was removed has none after it.
    (part ?? root.current)?.focus();
  }, [all, drafts]);

  const commentHere = () => {
    // The sheet of a phone would lie over what is written on the page.
    if (isNarrow) editor.get().openPanel(null);
    runCommand('comment-page');
  };

  return (
    <PanelBody
      foot={
        <>
          <Button size="xs" variant="default" fullWidth leftSection={<IconMessage size={16} aria-hidden />} onClick={commentHere}>
            Comment on this page
          </Button>
          <Signature />
        </>
      }
    >
      <div ref={root} tabIndex={-1} className={classes.all}>
        {all.length > 0 && <Filters people={people} />}
        <p role="status" className={classes.found}>
          {isReading && 'Looking for comments…'}
          {!isReading && all.length > 0 && (list.length === all.length ? counted(all.length) : `${list.length} of ${counted(all.length)}`)}
        </p>
        <StrayDrafts drafts={strays} onDone={() => refocus('', 'go')} />
        {!list.length && <Nothing count={all.length} isReading={isReading} />}
        {pages.map(({ id }, i) => {
          const here = byPage.get(id);
          return here ? (
            <PageOfComments
              key={id}
              number={i + 1}
              list={here}
              isPictured={redactions.pages.has(id)}
              covered={redactions.covered}
              chosen={chosen}
              keys={keys}
              refocus={refocus}
            />
          ) : null;
        })}
        {seen.length < list.length && (
          <Button size="xs" variant="default" fullWidth onClick={() => setLimit(seen.length + AT_ONCE)}>
            Show {Math.min(AT_ONCE, list.length - seen.length)} more
          </Button>
        )}
      </div>
    </PanelBody>
  );
}
