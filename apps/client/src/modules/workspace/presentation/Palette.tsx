////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { CloseButton, Modal, VisuallyHidden } from '@mantine/core';
import { BACKDROP_OPACITY } from '@pdf-editor/tokens';
import { IconSearch } from '@eightmile/icons/dynamic';
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor, TOOLS_PANEL, useEditor } from '../application/editorStore';
import { commitSession } from '../application/elements';
import { paletteItems, type PaletteItem } from '../application/palette';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { findIn } from '../domain/find';
import { isPress } from '../domain/keys';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './Palette.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Shortcut, { shortcutOf } from './Shortcut';
import { stylesTyping } from './keepTyping';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * A key that is held down goes on being pressed after it has closed the palette. What it was pressed for is done, so the
 * page behind hears nothing of the rest: Enter would press the button that has the focus again.
 */
const ignoreHeldKey = (): void => {
  const released = new AbortController();
  const options = { capture: true, signal: released.signal };
  window.addEventListener(
    'keydown',
    event => {
      if (!event.repeat) {
        released.abort();
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    options,
  );
  window.addEventListener('keyup', () => released.abort(), options);
};

/** Where the focus was. If that is gone by now, the document is next to it. */
const giveFocusBack = (before: Element | null): void => {
  const to = before?.isConnected ? before : document.querySelector('main');
  if (to instanceof HTMLElement) to.focus({ preventScroll: true });
};

/** At once and not a moment later, or the first letters that are typed would still go to the page. */
const takeFocus = (field: HTMLInputElement | null): void => field?.focus({ preventScroll: true });

const counted = (n: number): string => (n === 1 ? '1 command' : `${n} commands`);

/** Groups of neighbours. */
const grouped = (items: readonly PaletteItem[]): { group: string; members: PaletteItem[] }[] =>
  [...new Set(items.map(({ group }) => group))].map(group => ({ group, members: items.filter(item => item.group === group) }));

/**
 * Everything that can be done now, found by typing. The focus stays in the field, and the option that Enter would choose is
 * told to a screen reader as the arrows go through the list.
 */
const OpenPalette = () => {
  // What can be done changes with either of them.
  useDocument();
  useEditor();
  const [typed, setTyped] = useState('');
  const [pointedAt, setPointedAt] = useState<string | null>(null);
  const [before] = useState(() => document.activeElement);
  const list = useRef<HTMLDivElement>(null);
  /** Whether the list has to follow. It does not for the pointer, which is where it points already. */
  const follows = useRef(false);
  const id = useId();

  const items = findIn(paletteItems(), typed);
  const place = Math.max(
    0,
    items.findIndex(item => item.id === pointedAt),
  );
  const chosen = items.at(place);
  const optionId = (item: PaletteItem): string => `${id}-${item.id}`;

  /** Closes it, gives the focus back, and only then does what was chosen: that may want the focus for itself. */
  const leave = (item?: PaletteItem) => {
    ignoreHeldKey();
    flushSync(() => {
      if (item?.endsTyping) commitSession();
      // On a phone it was opened from the sheet of the tools, which would hide what happens now.
      if (item && editor.get().panel === TOOLS_PANEL) editor.get().openPanel(null);
      editor.set({ paletteOpen: false });
    });
    giveFocusBack(before);
    item?.run();
  };

  const step = (by: 1 | -1) => {
    follows.current = true;
    setPointedAt(items.at((place + by) % items.length)?.id ?? null);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // While a word is put together, as in Japanese, these keys belong to that.
    if (event.nativeEvent.isComposing) return;
    if (isPress('mod+k', event)) {
      event.preventDefault();
      if (!event.repeat) leave();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      step(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      // The Enter that opened the palette may still be held down.
      if (chosen && !event.repeat) leave(chosen);
    }
  };

  useLayoutEffect(() => {
    if (!follows.current) return;
    follows.current = false;
    // The first one brings the heading above it along.
    if (place === 0) list.current?.scrollTo({ top: 0 });
    else list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [place, typed]);

  return (
    <Modal.Root opened onClose={() => leave()} size={560} radius="lg" yOffset="var(--palette-offset)" className={classes.root} returnFocus={false}>
      {/* A press beside it closes it, and leaves what is being typed on the page as it is. */}
      <Modal.Overlay backgroundOpacity={BACKDROP_OPACITY} onMouseDown={event => event.preventDefault()} />
      <Modal.Content radius="lg" aria-label="Commands" {...stylesTyping}>
        <div className={classes.head}>
          <IconSearch size={20} className={classes.icon} aria-hidden />
          <input
            ref={takeFocus}
            data-autofocus
            type="text"
            role="combobox"
            className={classes.field}
            aria-label="What do you want to do?"
            placeholder="What do you want to do?"
            aria-autocomplete="list"
            aria-expanded={items.length > 0}
            aria-controls={items.length ? `${id}-list` : undefined}
            aria-activedescendant={chosen && optionId(chosen)}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="go"
            value={typed}
            onChange={event => {
              follows.current = true;
              setTyped(event.target.value);
              setPointedAt(null);
            }}
            onKeyDown={onKeyDown}
          />
          <CloseButton aria-label="Close" onClick={() => leave()} />
        </div>
        {/* The region is always there, or a screen reader would not hear what is put into it. */}
        <div role="status">
          {!items.length && <p className={classes.nothing}>Nothing that can be done now has that name. Try another word.</p>}
          {items.length > 0 && typed.trim() && <VisuallyHidden>{counted(items.length)}</VisuallyHidden>}
        </div>
        {items.length > 0 && (
          <div
            ref={list}
            id={`${id}-list`}
            role="listbox"
            aria-label="Commands"
            className={classes.list}
            // A press must not take the focus out of the field.
            onMouseDown={event => event.preventDefault()}
          >
            {grouped(items).map(({ group, members }) => (
              <div key={group} role="group" aria-labelledby={`${id}-${group}`}>
                <div id={`${id}-${group}`} role="presentation" className={classes.heading}>
                  {group}
                </div>
                {members.map(item => (
                  <div
                    key={item.id}
                    id={optionId(item)}
                    role="option"
                    aria-selected={item === chosen}
                    className={classes.option}
                    {...shortcutOf(item.keys)}
                    // Not as it comes under the pointer: the list moves under one that lies still.
                    onMouseMove={() => setPointedAt(item.id)}
                    onClick={() => leave(item)}
                  >
                    {item.icon && <item.icon size={18} className={classes.icon} aria-hidden />}
                    <span className={classes.label}>{item.label}</span>
                    {item.place && <span className={classes.place}>{item.place}</span>}
                    {item.keys && <Shortcut keys={item.keys} />}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </Modal.Content>
    </Modal.Root>
  );
};

const Palette = () => (useEditor(s => s.paletteOpen) ? <OpenPalette /> : null);

export default Palette;
