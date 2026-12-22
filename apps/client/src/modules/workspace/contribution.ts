////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { workspaceCommands } from './application/commands';
import { selectTool } from './application/selectTool';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { Contribution } from './application/contracts';
////////////////////////////////////////////////////////////////////////////////////////??

export const workspace: Contribution = {
  name: 'workspace',
  commands: workspaceCommands,
  tools: [
    {
      id: 'select',
      label: 'Select',
      icon: '↖',
      group: 'text',
      order: 1,
      behaviour: selectTool,
      hint: 'Click an edit or annotation to move, restyle, or delete it. Drag on empty space to select several.',
    },
  ],
};
