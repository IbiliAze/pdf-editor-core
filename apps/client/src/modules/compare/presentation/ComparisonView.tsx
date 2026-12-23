////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, CloseButton, Modal, SegmentedControl, Title } from '@mantine/core';
import { IconArrowsExchange } from '@eightmile/icons/dynamic';
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useEditor, useNarrow } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { chooseAnother, closeComparison, swapSides } from '../application/compare';
import { useComparison } from '../application/comparison';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './ComparisonView.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import ChangeList from './ChangeList';
import ChooseOther from './ChooseOther';
import PageViews, { type Way } from './PageViews';
import StepBar from './StepBar';
import Working from './Working';
////////////////////////////////////////////////////////////////////////////////////////??

const WAYS = [
  { value: 'beside', label: 'Side by side' },
  { value: 'over', label: 'Overlaid' },
];
const PARTS = [
  { value: 'changes', label: 'Changes' },
  { value: 'pages', label: 'Pages' },
];

/** A file that is dropped beside its place would take the place of the editor in this window. */
const keepOut = (event: DragEvent): void => event.preventDefault();

/** Two PDFs beside each other, over the whole window. The document behind it stays as it is. */
export default function ComparisonView() {
  const isChoosing = useComparison(s => s.stage === 'choosing');
  const isPaired = useComparison(s => s.pairs.length > 0);
  // Escape is for the question that lies on top.
  const isAsked = useEditor(s => s.locked !== null);
  const isNarrow = useNarrow();
  const [way, setWay] = useState<Way | null>(null);
  const [part, setPart] = useState('changes');
  const showPages = useCallback(() => setPart('pages'), []);
  const [before] = useState(() => document.activeElement);

  // Mantine gives the focus back to what had it when a dialog is closed, and not when it is taken away. A command that was
  // run from the palette has nothing to go back to but the document.
  useEffect(
    () => () => {
      const to = before instanceof HTMLElement && before.isConnected && before !== document.body ? before : document.querySelector('main');
      to?.focus({ preventScroll: true });
    },
    [before],
  );

  // What was pressed to choose a file, or another one, is gone with it. Without this the keys would go to nothing.
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const { current: own } = content;
    if (own && !own.contains(document.activeElement)) (own.querySelector<HTMLElement>('[data-autofocus]') ?? own).focus({ preventScroll: true });
  }, [isChoosing]);

  const shown = way ?? (isNarrow ? 'over' : 'beside');

  return (
    <Modal.Root
      opened
      fullScreen
      onClose={closeComparison}
      closeOnEscape={!isAsked}
      closeOnClickOutside={false}
      transitionProps={{ duration: 0 }}
      onDragOver={keepOut}
      onDrop={keepOut}
    >
      <Modal.Content ref={content} className={classes.window} radius={0}>
        <header className={classes.head}>
          <Modal.Title className={classes.title}>Compare two PDFs</Modal.Title>
          {isPaired && isNarrow && <SegmentedControl size="xs" aria-label="What to show" data={PARTS} value={part} onChange={setPart} />}
          {isPaired && !isNarrow && (
            <>
              <SegmentedControl size="xs" aria-label="How to show the pages" data={WAYS} value={shown} onChange={value => setWay(value as Way)} />
              <div className={classes.tools}>
                <Button size="xs" variant="default" leftSection={<IconArrowsExchange size={16} aria-hidden />} onClick={swapSides}>
                  Swap earlier and later
                </Button>
                <Button size="xs" variant="default" onClick={chooseAnother}>
                  Choose another PDF
                </Button>
              </div>
            </>
          )}
          <CloseButton aria-label="Close the comparison" title="Close the comparison" onClick={closeComparison} className={classes.close} />
        </header>
        {isChoosing && <ChooseOther />}
        {!isChoosing && !isPaired && <Working />}
        {isPaired && (
          <div className={classes.body}>
            <aside className={classes.side} hidden={isNarrow && part !== 'changes'} aria-label="Changes">
              <ChangeList onGo={showPages}>
                {isNarrow && (
                  <div className={classes.more}>
                    <Button size="xs" variant="default" onClick={swapSides}>
                      Swap earlier and later
                    </Button>
                    <Button size="xs" variant="default" onClick={chooseAnother}>
                      Choose another PDF
                    </Button>
                  </div>
                )}
              </ChangeList>
            </aside>
            <section className={classes.pages} hidden={isNarrow && part !== 'pages'} aria-label="Pages">
              <Title order={2} className={classes.unseen}>
                Pages
              </Title>
              {isNarrow && (
                <div className={classes.ways}>
                  <SegmentedControl size="xs" fullWidth aria-label="How to show the pages" data={WAYS} value={shown} onChange={value => setWay(value as Way)} />
                </div>
              )}
              <PageViews way={shown} isShown={!isNarrow || part === 'pages'} />
              {isNarrow && <StepBar />}
            </section>
          </div>
        )}
      </Modal.Content>
    </Modal.Root>
  );
}
