////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IconAdjustments, IconPointer } from '@eightmile/icons/dynamic';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { STYLE_PANEL } from './application/editorStore';
import { workspaceCommands } from './application/commands';
import { selectTool } from './application/selectTool';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { Contribution } from './application/contracts';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import StylePanel from './presentation/StylePanel';
////////////////////////////////////////////////////////////////////////////////////////??

export const workspace: Contribution = {
  name: 'workspace',
  commands: workspaceCommands,
  panels: [{ id: STYLE_PANEL, label: 'Style', icon: IconAdjustments, order: 15, Component: StylePanel }],
  tools: [
    {
      id: 'select',
      label: 'Select',
      icon: IconPointer,
      group: 'text',
      order: 1,
      behaviour: selectTool,
      hint: 'Click an edit or annotation to move, restyle, or delete it. Drag on empty space to select several.',
    },
  ],
};
