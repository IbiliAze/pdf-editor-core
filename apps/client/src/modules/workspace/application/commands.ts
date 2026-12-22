////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from './editorStore';
import { commitSession, deleteSelected, duplicateSelected, nudgeSelected, redo, undo } from './elements';
import { registry } from './registry';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isPress, type KeyPress } from '../domain/keys';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { Command } from './contracts';
////////////////////////////////////////////////////////////////////////////////////////??

const hasDocument = (): boolean => openDocument.get().pages.length > 0;
const hasSelection = (): boolean => editor.get().selectedIds.length > 0;

const nudge = (id: string, label: string, key: string, dx: number, dy: number): Command[] =>
  [1, 10].map(step => ({
    id: step === 1 ? id : `${id}-far`,
    label: step === 1 ? label : `${label}, further`,
    keys: [step === 1 ? key : `shift+${key}`],
    enabled: hasSelection,
    run: () => nudgeSelected(dx * step, dy * step),
  }));

export const workspaceCommands: readonly Command[] = [
  { id: 'undo', label: 'Undo', keys: ['mod+z'], enabled: () => openDocument.get().past.length > 0, run: undo },
  { id: 'redo', label: 'Redo', keys: ['mod+shift+z', 'mod+y'], enabled: () => openDocument.get().future.length > 0, run: redo },
  { id: 'duplicate', label: 'Duplicate the selection', keys: ['mod+d'], enabled: hasSelection, run: duplicateSelected },
  { id: 'remove', label: 'Remove the selection', keys: ['delete', 'backspace'], enabled: hasSelection, run: deleteSelected },
  {
    id: 'rest',
    label: 'Finish editing, then clear the selection',
    keys: ['escape'],
    run: () => {
      commitSession();
      editor.set({ selectedIds: [] });
    },
  },
  { id: 'zoom-in', label: 'Zoom in', keys: ['mod+=', 'mod++'], whileTyping: true, enabled: hasDocument, run: () => editor.get().zoomStep(1) },
  { id: 'zoom-out', label: 'Zoom out', keys: ['mod+-'], whileTyping: true, enabled: hasDocument, run: () => editor.get().zoomStep(-1) },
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
