////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ActionIcon, Text, TextInput, UnstyledButton } from '@mantine/core';
import {
  IconArrowDown,
  IconArrowLeft,
  IconArrowRight,
  IconArrowUp,
  IconChevronDown,
  IconChevronRight,
  IconEdit,
  IconPlus,
  IconTrash,
} from '@eightmile/icons/dynamic';
import type { Icon } from '@eightmile/icons';
import { useEffect, useId, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import {
  addBookmark,
  finishNaming,
  goToBookmark,
  MOVES,
  nameBookmark,
  readBookmarks,
  removeBookmark,
  useBookmarks,
  useBookmarksView,
} from '../application/bookmarks';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { countOf, movesFor, type Bookmark } from '../domain/outline';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './BookmarksSection.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** Deeper ones are set no further in: their names need the room. */
const DEEPEST = 6;

const nameOf = ({ title }: Bookmark): string => title.trim() || 'Without a name';

/** What has the focus after a change that puts the row in another place, where the browser would lose it. */
type Refocus = (id: string, part: string) => void;

const NameField = ({ bookmark, refocus }: { bookmark: Bookmark; refocus: Refocus }) => {
  const end = (title?: string) => {
    refocus(bookmark.id, 'go');
    finishNaming(title);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
    event.preventDefault();
    // Escape would close the sheet on a phone as well.
    event.stopPropagation();
    end(event.key === 'Enter' ? event.currentTarget.value : undefined);
  };
  return (
    <TextInput
      size="xs"
      className={classes.field}
      aria-label="Name of the bookmark"
      defaultValue={bookmark.title}
      autoFocus
      onFocus={event => event.currentTarget.select()}
      onKeyDown={onKeyDown}
      onBlur={event => finishNaming(event.currentTarget.value)}
    />
  );
};

const Action = ({ part, label, icon: Glyph, disabled, onClick }: { part: string; label: string; icon: Icon; disabled?: boolean; onClick: () => void }) => (
  <ActionIcon size={32} data-part={part} aria-label={label} title={label} disabled={disabled} onClick={onClick}>
    <Glyph size={17} aria-hidden />
  </ActionIcon>
);

const Actions = ({ bookmark, all, refocus }: { bookmark: Bookmark; all: readonly Bookmark[]; refocus: Refocus }) => {
  const { id } = bookmark;
  const can = movesFor(all, id);
  const move = (to: keyof typeof MOVES) => () => {
    refocus(id, to);
    MOVES[to](id);
  };
  const remove = () => {
    refocus(id, 'go');
    removeBookmark(id);
  };
  return (
    <div role="group" aria-label={`Change “${nameOf(bookmark)}”`} className={classes.actions}>
      <Action part="name" label="Rename" icon={IconEdit} onClick={() => nameBookmark(id)} />
      <Action part="up" label="Move up" icon={IconArrowUp} disabled={!can.up} onClick={move('up')} />
      <Action part="down" label="Move down" icon={IconArrowDown} disabled={!can.down} onClick={move('down')} />
      <Action part="out" label="Take out one level" icon={IconArrowLeft} disabled={!can.out} onClick={move('out')} />
      <Action part="in" label="Put under the one above" icon={IconArrowRight} disabled={!can.in} onClick={move('in')} />
      <Action part="remove" label="Remove" icon={IconTrash} onClick={remove} />
    </div>
  );
};

interface ListProps {
  bookmarks: readonly Bookmark[];
  all: readonly Bookmark[];
  depth: number;
  numbers: ReadonlyMap<string, number>;
  refocus: Refocus;
}

const List = ({ bookmarks, depth, ...rest }: ListProps) => (
  <ul className={classes.list}>
    {bookmarks.map(bookmark => (
      <Row key={bookmark.id} bookmark={bookmark} depth={depth} {...rest} />
    ))}
  </ul>
);

const Row = ({ bookmark, all, depth, numbers, refocus }: Omit<ListProps, 'bookmarks'> & { bookmark: Bookmark }) => {
  const { id, children, pageId, url, bold, italic } = bookmark;
  const isChosen = useBookmarksView(s => s.chosen === id);
  const isNaming = useBookmarksView(s => s.naming?.id === id);
  const isFolded = useBookmarksView(s => s.folded[id] ?? bookmark.closed ?? false);
  const name = nameOf(bookmark);
  const number = numbers.get(pageId ?? '');

  return (
    <li data-bookmark={id}>
      <div className={classes.row} data-chosen={isChosen || undefined} style={{ '--depth': Math.min(depth, DEEPEST) } as CSSProperties}>
        {children.length ? (
          <UnstyledButton
            className={classes.fold}
            aria-label={`What is under “${name}”`}
            aria-expanded={!isFolded}
            onClick={() => useBookmarksView.setState(({ folded }) => ({ folded: { ...folded, [id]: !isFolded } }))}
          >
            {isFolded ? <IconChevronRight size={14} aria-hidden /> : <IconChevronDown size={14} aria-hidden />}
          </UnstyledButton>
        ) : (
          <span className={classes.fold} />
        )}
        {isNaming ? (
          <NameField bookmark={bookmark} refocus={refocus} />
        ) : (
          <UnstyledButton
            className={classes.go}
            data-part="go"
            title={url ? `${name} (${url})` : name}
            aria-label={number === undefined ? name : `${name}, page ${number}`}
            aria-current={isChosen || undefined}
            onClick={() => void goToBookmark(bookmark)}
            onDoubleClick={() => nameBookmark(id)}
            onKeyDown={event => event.key === 'F2' && nameBookmark(id)}
          >
            <span className={classes.name} data-bold={bold} data-italic={italic}>
              {name}
            </span>
            <span className={classes.number}>{number ?? (url && 'Web')}</span>
          </UnstyledButton>
        )}
      </div>
      {isChosen && !isNaming && <Actions bookmark={bookmark} all={all} refocus={refocus} />}
      {children.length > 0 && !isFolded && <List bookmarks={children} all={all} depth={depth + 1} numbers={numbers} refocus={refocus} />}
    </li>
  );
};

/** The bookmarks of the document, one under another as a reader shows them: pressed to go there, and changed here. */
export default function BookmarksSection() {
  const id = useId();
  const bookmarks = useBookmarks();
  const sources = useDocument(s => s.sources);
  const pages = useDocument(s => s.pages);
  const asked = useBookmarksView(s => s.isOpen);
  const naming = useBookmarksView(s => s.naming);
  const section = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const focusNext = useRef<{ id: string; part: string } | null>(null);
  const isOpen = asked ?? bookmarks.length > 0;
  const count = countOf(bookmarks);
  const numbers = new Map(pages.map((page, index) => [page.id, index + 1]));

  useEffect(() => void readBookmarks(), [sources]);

  // Whoever works with the keyboard stays where they were.
  useLayoutEffect(() => {
    const { current } = focusNext;
    focusNext.current = null;
    if (!current) return;
    const row = section.current?.querySelector(`[data-bookmark="${CSS.escape(current.id)}"]`);
    const part = row?.querySelector<HTMLButtonElement>(`[data-part="${current.part}"]:not(:disabled)`) ?? row?.querySelector<HTMLElement>('[data-part="go"]');
    // One that was removed has none.
    (part ?? toggle.current)?.focus();
  }, [bookmarks, naming]);

  return (
    <section ref={section} aria-labelledby={id} className={classes.section}>
      <div className={classes.head}>
        <h2 className={classes.heading}>
          <UnstyledButton ref={toggle} id={id} className={classes.toggle} aria-expanded={isOpen} onClick={() => useBookmarksView.setState({ isOpen: !isOpen })}>
            {isOpen ? <IconChevronDown size={14} aria-hidden /> : <IconChevronRight size={14} aria-hidden />}
            Bookmarks
            {count > 0 && <span className={classes.count}>{count}</span>}
          </UnstyledButton>
        </h2>
        <ActionIcon size={32} aria-label="Add a bookmark for this page" title="Add a bookmark for this page" onClick={() => void addBookmark()}>
          <IconPlus size={17} aria-hidden />
        </ActionIcon>
      </div>
      {isOpen &&
        (count ? (
          <div className={classes.scroll}>
            <List
              bookmarks={bookmarks}
              all={bookmarks}
              depth={0}
              numbers={numbers}
              refocus={(target, part) => {
                focusNext.current = { id: target, part };
              }}
            />
          </div>
        ) : (
          <Text size="sm" c="dimmed">
            There are none yet. A bookmark takes whoever reads the file to its page.
          </Text>
        ))}
    </section>
  );
}
