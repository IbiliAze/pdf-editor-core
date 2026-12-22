////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { Task } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from './editorStore';
import { registry } from './registry';
////////////////////////////////////////////////////////////////////////////////////////??

/** Puts the tool in hand, or opens the panel, that does what somebody came for. */
export const startTask = (task: Task): void => {
  const { tools, panels } = registry();
  const tool = tools.find(candidate => candidate.task === task);
  const panel = panels.find(candidate => candidate.task === task);
  if (tool) editor.get().setTool(tool.id);
  if (panel) editor.set({ panel: panel.id });
};
