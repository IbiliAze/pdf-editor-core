////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ActionIcon, Alert, Button, Progress, VisuallyHidden } from '@mantine/core';
import { IconArrowsExchange, IconArrowsMove, IconChevronDown, IconChevronUp, IconInfoCircle, IconMinus, IconPlus } from '@eightmile/icons/dynamic';
import { memo, useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { comparison, useComparison, type Comparison } from '../application/comparison';
import { goTo, stepBy } from '../application/goTo';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { deedOf, type Deed, type Later } from '../domain/describe';
import { asText, COMPARED, counted, inWords, NOT_COMPARED, notInFull, type PairSaid } from '../domain/inWords';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './ChangeList.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** The words say it too: this is to be seen at a glance. */
const SIGNS: Record<Deed, typeof IconPlus> = { in: IconPlus, out: IconMinus, other: IconArrowsExchange, moved: IconArrowsMove };

const KEYS: Record<string, (at: number, last: number) => number> = {
  ArrowDown: (at, last) => Math.min(last, at + 1),
  ArrowUp: at => Math.max(0, at - 1),
  Home: () => 0,
  End: (_at, last) => last,
};

const listAsText = (): string => {
  const { a, b, later, missing, ...told } = comparison.get();
  const names = [b?.name ?? '', a?.name ?? ''];
  const [earlier, last] = later === 'a' ? names : names.toReversed();
  return asText(inWords({ ...told, later }), { earlier, later: last, missing });
};

const CopyButton = () => {
  const [said, setSaid] = useState('');
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(listAsText());
      setSaid('Copied');
    } catch {
      setSaid('This browser did not allow it');
    }
  };
  return (
    <span className={classes.copy}>
      <Button size="compact-xs" variant="subtle" color="gray" onClick={() => void copy()}>
        Copy the list
      </Button>
      <span role="status">{said}</span>
    </span>
  );
};

interface RowProps {
  said: PairSaid['changes'][number];
  later: Later;
  /** The Tab key reaches the first one until another was gone to. */
  isFirst: boolean;
  onGo: () => void;
}

/** Each looks for itself whether it was gone to, so that a list of thousands is not made anew at every step through it. */
const ChangeRow = ({ said: { id, change, page, text }, later, isFirst, onGo }: RowProps) => {
  const isCurrent = useComparison(s => s.current === id);
  const isReachable = useComparison(s => s.current === id || (isFirst && s.current === null));
  const button = useRef<HTMLButtonElement>(null);
  // It can be gone to from the arrows above the list, or from its mark on the page.
  useEffect(() => {
    if (isCurrent) button.current?.scrollIntoView({ block: 'nearest' });
  }, [isCurrent]);
  const deed = deedOf(change, later);
  const Sign = SIGNS[deed];
  return (
    <li>
      <button
        ref={button}
        type="button"
        className={classes.change}
        data-change={id}
        aria-current={isCurrent || undefined}
        tabIndex={isReachable ? 0 : -1}
        onClick={() => {
          goTo(id);
          onGo();
        }}
      >
        <span className={classes.sign} data-deed={deed}>
          <Sign size={14} aria-hidden />
        </span>
        <span className={classes.text}>
          <VisuallyHidden>{page}: </VisuallyHidden>
          {text}
        </span>
      </button>
    </li>
  );
};

type Told = Pick<Comparison, 'pairs' | 'changes' | 'notes' | 'later'>;

const NOTHING_TOLD: Told = { pairs: [], changes: [], notes: [], later: 'a' };

interface PairProps {
  said: PairSaid;
  later: Later;
  /** The change that the Tab key reaches first. */
  first: string | undefined;
  onGo: () => void;
}

/** Page after page is told while they are compared, and those that nothing new is said of are left as they are. */
const isAsBefore = (one: PairProps, other: PairProps): boolean =>
  one.later === other.later &&
  one.first === other.first &&
  one.onGo === other.onGo &&
  one.said.name === other.said.name &&
  one.said.notes.join() === other.said.notes.join() &&
  one.said.changes.length === other.said.changes.length &&
  one.said.changes.every(({ id, text }, i) => id === other.said.changes[i].id && text === other.said.changes[i].text);

const Pair = memo(function Pair({ said: { name, changes, notes }, later, first, onGo }: PairProps) {
  return (
    <section className={classes.pair} aria-label={name}>
      <h3 className={classes.name}>{name}</h3>
      {changes.length > 0 && (
        <ul className={classes.changes}>
          {changes.map(change => (
            <ChangeRow key={change.id} said={change} later={later} isFirst={change.id === first} onGo={onGo} />
          ))}
        </ul>
      )}
      {notes.map(note => (
        <p key={note} className={classes.note}>
          <IconInfoCircle size={16} aria-hidden />
          <span>{note}</span>
        </p>
      ))}
    </section>
  );
}, isAsBefore);

const Pairs = memo(function Pairs({ told, onGo }: { told: Told; onGo: () => void }) {
  const said = useMemo(() => inWords(told), [told]);
  const first = said.find(({ changes }) => changes.length)?.changes[0].id;
  return said.map(pair => <Pair key={pair.row} said={pair} later={told.later} first={first} onGo={onGo} />);
});

/** All that was found, page by page. Pressing one shows it on its pages. */
export default function ChangeList({ onGo, children }: { onGo: () => void; children?: ReactNode }) {
  const { stage, doing, share, later, pairs, changes, notes, missing } = useComparison();
  const list = useRef<HTMLDivElement>(null);
  // A long list is put together while the window goes on answering.
  const told = useDeferredValue(
    useMemo(() => ({ pairs, changes, notes, later }), [pairs, changes, notes, later]),
    NOTHING_TOLD,
  );
  const isDone = stage === 'done';

  /** The arrows go from one to the next, as in any list. The Tab key leaves it. */
  const onKey = (event: KeyboardEvent): void => {
    const buttons = [...(list.current?.querySelectorAll<HTMLButtonElement>('[data-change]') ?? [])];
    const at = buttons.indexOf(event.target as HTMLButtonElement);
    const { [event.key]: next } = KEYS;
    if (at < 0 || !next) return;
    event.preventDefault();
    const button = buttons[next(at, buttons.length - 1)];
    button.focus();
    goTo(button.dataset.change as string);
  };

  const count = notInFull(notes);
  const partly = count ? `${counted(count, 'page')} could not be compared in full.` : '';
  const title = changes.length ? counted(changes.length, 'change') : isDone ? 'No changes were found' : 'No changes';
  return (
    <div className={classes.panel}>
      <div className={classes.head}>
        <h2 className={classes.title}>{isDone ? title : `${title} so far`}</h2>
        <div className={classes.steps}>
          <ActionIcon aria-label="Previous change" title="Previous change" disabled={!changes.length} onClick={() => stepBy(-1)}>
            <IconChevronUp size={18} aria-hidden />
          </ActionIcon>
          <ActionIcon aria-label="Next change" title="Next change" disabled={!changes.length} onClick={() => stepBy(1)}>
            <IconChevronDown size={18} aria-hidden />
          </ActionIcon>
        </div>
      </div>
      {isDone && partly && <p className={classes.partly}>{partly} What was left out is said with the page.</p>}
      <VisuallyHidden role="status">
        {isDone ? `The comparison is done. ${title}. ${partly}` : 'The words are compared. The pictures of the pages follow.'}
      </VisuallyHidden>
      {!isDone && (
        <div className={classes.doing}>
          <span>{doing}</span>
          <Progress size="xs" value={share * 100} aria-label="How much is done" />
        </div>
      )}
      <div ref={list} className={classes.list} onKeyDown={onKey}>
        {missing.length > 0 && (
          <Alert color="warning" title="Not compared">
            {missing.join(' ')}
          </Alert>
        )}
        <Pairs told={told} onGo={onGo} />
        {children}
        <div className={classes.scope}>
          <p>{COMPARED}</p>
          <p>{NOT_COMPARED}</p>
          {isDone && <CopyButton />}
        </div>
      </div>
    </div>
  );
}
