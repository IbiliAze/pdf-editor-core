////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { Icon } from '@eightmile/icons';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { runCommand } from './commands';
import { editor, STYLE_PANEL } from './editorStore';
import { registry } from './registry';
import { TOOL_GROUPS } from './toolGroups';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Findable } from '../domain/find';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { Command } from './contracts';
////////////////////////////////////////////////////////////////////////////////////////??

/** Something the palette offers. */
export interface PaletteItem extends Findable {
  id: string;
  group: 'Actions' | 'Tools' | 'Panels';
  icon?: Icon;
  /** Where it is found otherwise. */
  place?: string;
  keys?: string;
  /** What is being typed on a page is finished first, as it is by a press on a button. */
  endsTyping: boolean;
  run: () => void;
}

const USUAL_ORDER = 50;

const isOffered = ({ listed, enabled }: Command): boolean => {
  if (listed === false) return false;
  return (enabled?.() ?? true) && (listed?.() ?? true);
};

/** All that can be done at this moment, and nothing else: with no document open there are no tools and no panels. */
export const paletteItems = (): PaletteItem[] => {
  const { commands, tools, panels } = registry();
  const actions = commands
    .filter(isOffered)
    .sort((a, b) => (a.order ?? USUAL_ORDER) - (b.order ?? USUAL_ORDER))
    .map(({ id, label, words, keys, whileTyping }): PaletteItem => {
      return { id: `command-${id}`, group: 'Actions', label, words, keys: keys?.[0], endsTyping: !whileTyping, run: () => runCommand(id) };
    });
  if (!openDocument.get().pages.length) return actions;
  return [
    ...actions,
    ...tools.map(({ id, label, icon, group }): PaletteItem => {
      const place = TOOL_GROUPS.find(known => known.group === group)?.label;
      return { id: `tool-${id}`, group: 'Tools', label, icon, place, words: place, endsTyping: true, run: () => editor.get().setTool(id) };
    }),
    // Only the type of what is being typed can be changed while it is.
    ...panels.map(({ id, label, icon }): PaletteItem => {
      return { id: `panel-${id}`, group: 'Panels', label, icon, endsTyping: id !== STYLE_PANEL, run: () => editor.get().openPanel(id) };
    }),
  ];
};
