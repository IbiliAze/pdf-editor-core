////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ActionIcon, Button } from '@mantine/core';
import { IconArrowDown, IconArrowUp, IconCopy, IconPageBreak, IconPlus, IconRotateClockwise, IconTrash, IconUpload } from '@eightmile/icons/dynamic';
import type { Icon } from '@eightmile/icons';
import { useCallback, useEffect, useRef, useState } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
import { editor, insertPdf, PanelBody, PanelSections, useEditor } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { askToCrop } from '../application/crop';
import { deletePages, duplicatePages, extractPages, insertBlank, movePages, rotatePages, useSplitting } from '../application/pageActions';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './PagesPanel.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { IconCrop } from '../../../components/icons';
import Thumbnail from './Thumbnail';
////////////////////////////////////////////////////////////////////////////////////////??

/** Nearer than this is a press with an unsteady hand. */
const THRESHOLD = 6;

const Action = ({
  label,
  icon: Icon,
  mirrored,
  disabled,
  onClick,
}: {
  label: string;
  icon: Icon;
  mirrored?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) => (
  <ActionIcon size={32} aria-label={label} title={label} disabled={disabled} onClick={onClick}>
    <Icon size={17} className={mirrored ? classes.mirrored : undefined} aria-hidden />
  </ActionIcon>
);

/** Every page, small: chosen here, put in another order by dragging, and turned, copied or taken out. */
export default function PagesPanel() {
  const pages = useDocument(s => s.pages);
  const activePageId = useEditor(s => s.activePageId);
  const [selected, setSelected] = useState<string[]>([]);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const insertInput = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const drag = useRef<{ ids: string[]; started: boolean; y: number; at: number | null } | null>(null);

  // A page that is gone cannot be selected.
  useEffect(() => {
    setSelected(before => before.filter(id => pages.some(page => page.id === id)));
  }, [pages]);

  /** What a button beside a page is for: the page, or all that are selected when it is one of them. */
  const targets = (id: string): string[] => (selected.includes(id) && selected.length > 1 ? selected : [id]);

  const indexAt = useCallback((clientY: number): number => {
    const shown = [...(list.current?.querySelectorAll<HTMLElement>('[data-thumb-index]') ?? [])];
    const below = shown.findIndex(node => {
      const { top, height } = node.getBoundingClientRect();
      return clientY < top + height / 2;
    });
    return below < 0 ? shown.length : below;
  }, []);

  useEffect(() => {
    const onMove = ({ clientY }: PointerEvent) => {
      const { current } = drag;
      if (!current || (!current.started && Math.abs(clientY - current.y) < THRESHOLD)) return;
      current.started = true;
      current.at = indexAt(clientY);
      setDropAt(current.at);
    };
    const end = (event: PointerEvent) => {
      const { current } = drag;
      drag.current = null;
      setDropAt(null);
      if (event.type === 'pointerup' && current?.started && current.at !== null) movePages(current.ids, current.at);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, [indexAt]);

  /** Selects a page as a list does: alone, with the ones before, or with all between it and the last. */
  const choose = (index: number, keys: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }): string[] => {
    const { id } = pages[index];
    const last = pages.findIndex(page => page.id === selected.at(-1));
    let next = selected.includes(id) ? selected : [id];
    if (keys.shiftKey && last >= 0) next = pages.slice(Math.min(last, index), Math.max(last, index) + 1).map(page => page.id);
    else if (keys.metaKey || keys.ctrlKey) next = selected.includes(id) ? selected.filter(other => other !== id) : [...selected, id];
    setSelected(next);
    editor.get().showPage(id);
    return next.length ? next : [id];
  };

  /** One place up or down, for whoever does not drag. */
  const step = (id: string, by: 1 | -1) => {
    const ids = targets(id);
    const places = ids.map(target => pages.findIndex(page => page.id === target));
    movePages(ids, by === 1 ? Math.max(...places) + 2 : Math.min(...places) - 1);
  };
  const isAtEnd = (id: string, end: number): boolean => targets(id).includes(pages[end]?.id);

  const anchor = selected.at(-1) ?? activePageId;

  return (
    <>
      <PanelBody
        flush
        foot={
          <>
            <div className={classes.buttons}>
              <Button size="xs" variant="default" leftSection={<IconPlus size={16} aria-hidden />} onClick={() => insertBlank(anchor, 'same')}>
                Blank page
              </Button>
              <Button size="xs" variant="default" leftSection={<IconUpload size={16} aria-hidden />} onClick={() => insertInput.current?.click()}>
                Insert PDF
              </Button>
              <Button
                size="xs"
                variant="default"
                leftSection={<IconCopy size={16} aria-hidden />}
                disabled={!selected.length}
                title="Download the selected pages as their own file"
                onClick={() => void extractPages(selected)}
              >
                Extract
              </Button>
              <Button size="xs" variant="default" leftSection={<IconPageBreak size={16} aria-hidden />} onClick={() => useSplitting.setState({ open: true })}>
                Split
              </Button>
            </div>
            <input
              ref={insertInput}
              type="file"
              accept="application/pdf"
              aria-label="Insert a PDF"
              data-insert-pdf
              hidden
              onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void insertPdf(file, anchor);
              }}
            />
          </>
        }
      >
        <PanelSections panel="pages" />
        <ol className={classes.list} ref={list}>
          {pages.map((page, index) => (
            <li
              key={page.id}
              className={classes.page}
              data-thumb-index={index}
              data-chosen={selected.includes(page.id) || undefined}
              data-drop={dropAt === index ? 'before' : dropAt === pages.length && index === pages.length - 1 ? 'after' : undefined}
            >
              <button
                type="button"
                className={classes.preview}
                aria-label={`Page ${index + 1}`}
                aria-pressed={selected.includes(page.id)}
                aria-current={activePageId === page.id ? 'page' : undefined}
                onPointerDown={event => {
                  const ids = choose(index, event);
                  // A finger scrolls the list. The arrows move a page there.
                  if (event.pointerType !== 'touch') drag.current = { ids, started: false, y: event.clientY, at: null };
                }}
                onClick={event => {
                  // A pointer has chosen already. This is the keyboard's press.
                  if (event.detail === 0) choose(index, event);
                }}
              >
                <Thumbnail page={page} />
              </button>
              <div className={classes.side}>
                <span className={classes.number} aria-hidden>
                  {index + 1}
                </span>
                <div role="group" aria-label={`Page ${index + 1}`} className={classes.actions}>
                  <Action label="Rotate left" icon={IconRotateClockwise} mirrored onClick={() => rotatePages(targets(page.id), -90)} />
                  <Action label="Rotate right" icon={IconRotateClockwise} onClick={() => rotatePages(targets(page.id), 90)} />
                  <Action label="Move up" icon={IconArrowUp} disabled={isAtEnd(page.id, 0)} onClick={() => step(page.id, -1)} />
                  <Action label="Move down" icon={IconArrowDown} disabled={isAtEnd(page.id, pages.length - 1)} onClick={() => step(page.id, 1)} />
                  <Action label="Crop" icon={IconCrop} onClick={() => askToCrop(targets(page.id))} />
                  <Action label="Duplicate" icon={IconCopy} onClick={() => duplicatePages(targets(page.id))} />
                  <Action label="Delete" icon={IconTrash} disabled={pages.length <= targets(page.id).length} onClick={() => deletePages(targets(page.id))} />
                </div>
              </div>
            </li>
          ))}
        </ol>
      </PanelBody>
    </>
  );
}
