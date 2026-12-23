////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { ToolGroup } from './contracts';
////////////////////////////////////////////////////////////////////////////////////////??

/** What the tools are sorted by, in the order they are shown. */
export const TOOL_GROUPS: readonly { group: ToolGroup; label: string }[] = [
  { group: 'text', label: 'Text' },
  { group: 'insert', label: 'Insert' },
  { group: 'protect', label: 'Protect' },
  { group: 'markup', label: 'Mark up' },
  { group: 'shapes', label: 'Shapes' },
  { group: 'page', label: 'Page' },
];
