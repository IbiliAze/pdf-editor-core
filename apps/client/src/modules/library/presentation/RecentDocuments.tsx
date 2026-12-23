////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ActionIcon, Button, Checkbox } from '@mantine/core';
import { IconFile, IconTrash } from '@eightmile/icons/dynamic';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useLibrary, type NotKept } from '../application/library';
import { keepDocuments, openRecent, refreshRecent, removeAllRecent, removeRecent } from '../application/recent';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { howLongAgo } from '../domain/ago';
import { LARGEST_MB } from '../domain/limits';
import type { RecentDocument } from '../domain/record';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './RecentDocuments.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

const counted = (n: number, what: string): string => `${n} ${what}${n === 1 ? '' : 's'}`;

const CANNOT_OPEN = {
  newer: 'Kept by a newer version of the editor. Reload this page to open it.',
  damaged: 'Part of it is missing or damaged, so it cannot be opened.',
};

/** What is known of a document, under its name. */
const aboutOf = ({ state, pageCount, savedAt, work }: RecentDocument, isOpen: boolean): string => {
  if (state !== 'ready') return CANNOT_OPEN[state];
  const when = isOpen ? 'open now' : howLongAgo(savedAt, Date.now());
  return [counted(pageCount, 'page'), when, ...(work === 'here' ? ['changes not downloaded'] : [])].join(' · ');
};

/** A question in the place of what it is about. The answer that changes nothing has the focus. */
const Question = ({ words, stay, go, onStay, onGo }: QuestionProps) => {
  const id = useId();
  const safe = useRef<HTMLButtonElement>(null);
  useEffect(() => safe.current?.focus({ preventScroll: true }), []);
  return (
    <div role="group" aria-labelledby={id} className={classes.question}>
      <p id={id} className={classes.words}>
        {words}
      </p>
      <div className={classes.answers}>
        <Button ref={safe} size="xs" variant="default" onClick={onStay}>
          {stay}
        </Button>
        <Button size="xs" variant="light" color="negative" onClick={onGo}>
          {go}
        </Button>
      </div>
    </div>
  );
};

interface QuestionProps {
  words: ReactNode;
  stay: string;
  go: string;
  onStay: () => void;
  onGo: () => void;
}

const Row = ({ recent, isOpen }: { recent: RecentDocument; isOpen: boolean }) => {
  const [isAsking, setIsAsking] = useState(false);
  const remover = useRef<HTMLButtonElement>(null);
  const { id, name, picture, state, work } = recent;
  const about = aboutOf(recent, isOpen);

  if (isAsking)
    return (
      <Question
        words={
          <>
            Remove <strong>{name}</strong>? It has changes that were not downloaded. They cannot be brought back.
          </>
        }
        stay="Keep it"
        go="Remove it"
        onStay={() => {
          setIsAsking(false);
          // It is in the page again with the next frame.
          requestAnimationFrame(() => remover.current?.focus({ preventScroll: true }));
        }}
        onGo={() => void removeRecent(id)}
      />
    );

  const face = (
    <>
      <span className={classes.picture}>{picture ? <img src={picture} alt="" /> : <IconFile size={18} aria-hidden />}</span>
      <span className={classes.text}>
        <span className={classes.name} title={name}>
          {name}
        </span>
        <span className={classes.about}>{about}</span>
      </span>
    </>
  );
  return (
    <div className={classes.row}>
      {state === 'ready' && !isOpen ? (
        <button type="button" className={classes.open} onClick={() => void openRecent(recent)}>
          {face}
          <span className={classes.verb}>Open</span>
        </button>
      ) : (
        <div className={classes.still}>{face}</div>
      )}
      <ActionIcon ref={remover} aria-label={`Remove ${name}`} title="Remove" onClick={() => (work === 'here' ? setIsAsking(true) : void removeRecent(id))}>
        <IconTrash size={17} aria-hidden />
      </ActionIcon>
    </div>
  );
};

const NOT_KEPT: Record<NotKept, string> = {
  protected: 'The open document is not kept, because a PDF in it was protected.',
  large: `The open document is not kept, because it is larger than ${LARGEST_MB} MB.`,
  room: 'The open document is not kept, because this browser has no room for it.',
  failed: 'The open document is not kept, because this browser refused it.',
  removed: 'The open document is not kept, because it was removed.',
};

interface RecentDocumentsProps {
  /** What stands over the list already has its name, as a dialog does. */
  isTitled?: boolean;
  limit?: number;
  onAll?: () => void;
}

/** The documents that are kept in this browser, and whether any are. The same on the empty desk and in the dialog. */
const RecentDocuments = ({ isTitled = false, limit = Infinity, onAll }: RecentDocumentsProps) => {
  const { recent, isOn, isBlocked, notKept } = useLibrary();
  const changes = useLibrary(s => s.changes);
  const openId = useDocument(s => s.documentId);
  const [asked, setAsked] = useState<'all' | 'off' | null>(null);
  const headingId = useId();
  const noteId = useId();

  useEffect(() => void refreshRecent(), [changes]);

  if (isBlocked) return <p className={classes.quiet}>This browser keeps nothing for this page, so your documents are not kept. Download what you need.</p>;

  const documents = recent ?? [];
  const shown = documents.slice(0, limit);
  const close = () => setAsked(null);
  return (
    <div className={classes.library}>
      {shown.length > 0 && (
        <section aria-labelledby={headingId} className={classes.section}>
          <div className={classes.head}>
            {isTitled ? (
              <p id={headingId} className={classes.quiet}>
                {counted(documents.length, 'document')}
              </p>
            ) : (
              <h2 id={headingId} className={classes.heading}>
                Recent documents
              </h2>
            )}
            {asked !== 'all' && (
              <Button size="compact-xs" variant="subtle" color="gray" onClick={() => setAsked('all')}>
                Remove all
              </Button>
            )}
          </div>
          {asked === 'all' && (
            <Question
              words={`Remove ${counted(documents.length, 'document')} from this browser? Changes that were not downloaded cannot be brought back.`}
              stay="Keep them"
              go="Remove all"
              onStay={close}
              onGo={() => {
                close();
                void removeAllRecent();
              }}
            />
          )}
          <ul className={classes.list}>
            {shown.map(item => (
              <li key={item.id}>
                <Row recent={item} isOpen={item.id === openId} />
              </li>
            ))}
          </ul>
          {documents.length > shown.length && (
            <Button size="xs" variant="subtle" color="gray" className={classes.more} onClick={onAll}>
              Show all {documents.length}
            </Button>
          )}
        </section>
      )}
      <div className={classes.choice}>
        {openId && isOn && notKept && <p className={classes.quiet}>{NOT_KEPT[notKept]} Download it to keep your changes.</p>}
        <Checkbox
          label="Keep the documents I work on in this browser"
          aria-describedby={noteId}
          checked={isOn}
          onChange={event => {
            keepDocuments(event.currentTarget.checked);
            setAsked(!event.currentTarget.checked && documents.length > 0 ? 'off' : null);
          }}
        />
        <p id={noteId} className={`${classes.quiet} ${classes.note}`}>
          They stay on this device and are never sent. Anybody who uses this browser can open them.
        </p>
        {asked === 'off' && !isOn && (
          <Question
            words={`From now on nothing is added. Remove the ${counted(documents.length, 'document')} kept so far as well?`}
            stay="Leave them"
            go="Remove them"
            onStay={close}
            onGo={() => {
              close();
              void removeAllRecent();
            }}
          />
        )}
      </div>
    </div>
  );
};

export default RecentDocuments;
