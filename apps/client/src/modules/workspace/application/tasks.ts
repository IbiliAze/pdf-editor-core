////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { Task } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from './editorStore';
import { registry } from './registry';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { Command } from './contracts';
////////////////////////////////////////////////////////////////////////////////////////??

/** At once, or when the document that it needs has been opened. */
const runWhenReady = (command: Command): void => {
  const isReady = () => command.enabled?.() ?? true;
  if (isReady()) {
    command.run();
    return;
  }
  const stop = openDocument.subscribe(() => {
    if (!isReady()) return;
    stop();
    command.run();
  });
};

/** Puts the tool in hand, opens the panel or runs the command that does what somebody came for. */
export const startTask = (task: Task): void => {
  const { tools, panels, commands } = registry();
  const tool = tools.find(candidate => candidate.task === task);
  const panel = panels.find(candidate => candidate.task === task);
  const command = commands.find(candidate => candidate.task === task);
  if (tool) editor.get().setTool(tool.id);
  if (panel) editor.get().openPanel(panel.id);
  if (command) runWhenReady(command);
};
