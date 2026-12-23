////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { MantineColorScheme } from '@mantine/core';
import { REPORT_URL } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from './editorStore';
import { commitSession, deleteSelected, duplicateSelected, nudgeSelected, redo, undo } from './elements';
import { choosePdf } from './files';
import { registry } from './registry';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isPress, type KeyPress } from '../domain/keys';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { Command } from './contracts';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { isSchemeChosen, setScheme } from '../../../theme/appearance';
////////////////////////////////////////////////////////////////////////////////////////??

const hasDocument = (): boolean => openDocument.get().pages.length > 0;
const hasSelection = (): boolean => editor.get().selectedIds.length > 0;

/** What is being typed is kept first, or a step back would lose it. */
const afterTyping = (step: () => void) => (): void => {
  commitSession();
  step();
};

const nudge = (id: string, label: string, key: string, dx: number, dy: number): Command[] =>
  [1, 10].map(step => ({
    id: step === 1 ? id : `${id}-far`,
    label: step === 1 ? label : `${label}, further`,
    keys: [step === 1 ? key : `shift+${key}`],
    enabled: hasSelection,
    listed: false,
    run: () => nudgeSelected(dx * step, dy * step),
  }));

/** The one that is chosen already is not offered. */
const theme = (scheme: MantineColorScheme, label: string, words: string): Command => ({
  id: `theme-${scheme}`,
  label,
  words: `appearance mode ${words}`,
  order: 80,
  whileTyping: true,
  enabled: () => !isSchemeChosen(scheme),
  run: () => setScheme(scheme),
});

export const workspaceCommands: readonly Command[] = [
  { id: 'palette', label: 'Commands', keys: ['mod+k'], whileTyping: true, listed: false, run: () => editor.set({ paletteOpen: true }) },
  { id: 'open', label: 'Open a PDF', words: 'file choose upload', order: 5, run: choosePdf },
  { id: 'undo', label: 'Undo', words: 'back', order: 20, keys: ['mod+z'], enabled: () => openDocument.get().past.length > 0, run: afterTyping(undo) },
  {
    id: 'redo',
    label: 'Redo',
    words: 'again',
    order: 20,
    keys: ['mod+shift+z', 'mod+y'],
    enabled: () => openDocument.get().future.length > 0,
    run: afterTyping(redo),
  },
  { id: 'duplicate', label: 'Duplicate the selection', words: 'copy', order: 21, keys: ['mod+d'], enabled: hasSelection, run: duplicateSelected },
  { id: 'remove', label: 'Remove the selection', words: 'delete', order: 21, keys: ['delete', 'backspace'], enabled: hasSelection, run: deleteSelected },
  {
    id: 'rest',
    label: 'Finish editing, then clear the selection',
    keys: ['escape'],
    listed: false,
    run: () => {
      commitSession();
      editor.set({ selectedIds: [] });
    },
  },
  {
    id: 'zoom-in',
    label: 'Zoom in',
    words: 'larger bigger',
    order: 60,
    keys: ['mod+=', 'mod++'],
    whileTyping: true,
    enabled: hasDocument,
    run: () => editor.get().zoomStep(1),
  },
  {
    id: 'zoom-out',
    label: 'Zoom out',
    words: 'smaller',
    order: 60,
    keys: ['mod+-'],
    whileTyping: true,
    enabled: hasDocument,
    run: () => editor.get().zoomStep(-1),
  },
  {
    id: 'fit',
    label: 'Fit the page to the window',
    words: 'zoom width',
    order: 60,
    keys: ['mod+0'],
    whileTyping: true,
    enabled: hasDocument,
    run: () => editor.set({ fitMode: 'width' }),
  },
  theme('light', 'Light theme', 'bright day'),
  theme('dark', 'Dark theme', 'night'),
  theme('auto', 'System theme', 'device auto'),
  { id: 'help', label: 'Shortcuts and tools', words: 'help keyboard about', order: 90, run: () => editor.set({ helpOpen: true }) },
  {
    id: 'report',
    label: 'Report a problem or ask for a feature',
    words: 'idea bug issue feedback github help',
    order: 91,
    run: () => void window.open(REPORT_URL, '_blank', 'noopener,noreferrer'),
  },
  ...nudge('nudge-left', 'Move the selection left', 'arrowleft', -1, 0),
  ...nudge('nudge-right', 'Move the selection right', 'arrowright', 1, 0),
  ...nudge('nudge-up', 'Move the selection up', 'arrowup', 0, -1),
  ...nudge('nudge-down', 'Move the selection down', 'arrowdown', 0, 1),
];

export const runCommand = (id: string): void => {
  const command = registry().commands.find(candidate => candidate.id === id);
  if (command && (command.enabled?.() ?? true)) command.run();
};

/** The command a key press asks for, if it asks for one that can be carried out. */
export const commandFor = (press: KeyPress, typing: boolean): Command | undefined =>
  registry().commands.find(command => (!typing || command.whileTyping) && command.keys?.some(keys => isPress(keys, press)) && (command.enabled?.() ?? true));
