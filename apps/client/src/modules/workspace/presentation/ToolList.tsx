////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Tooltip } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useEditor } from '../application/editorStore';
import { commitSession } from '../application/elements';
import { registry } from '../application/registry';
import { TOOL_GROUPS } from '../application/toolGroups';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { ToolDef } from '../application/contracts';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './ToolList.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** The tools, by what they are for. In a folded sidebar they are icons, and a tooltip says which is which. */
const ToolList = ({ folded = false, sheet = false, onChosen }: { folded?: boolean; sheet?: boolean; onChosen?: () => void }) => {
  const inHand = useEditor(s => s.tool);
  const setTool = useEditor(s => s.setTool);
  const hasDocument = useDocument(s => s.pages.length > 0);
  const { tools } = registry();

  const choose = (id: string) => {
    commitSession();
    setTool(id);
    onChosen?.();
  };

  const button = ({ id, label, icon: Icon, group }: ToolDef) => (
    <Tooltip key={id} label={label} position={folded ? 'right' : 'top'} withArrow openDelay={200} disabled={sheet || !(folded || group === 'shapes')}>
      <button type="button" className={classes.tool} aria-pressed={inHand === id} disabled={!hasDocument} onClick={() => choose(id)}>
        <Icon size={20} className={classes.icon} aria-hidden />
        <span className={classes.label}>{label}</span>
      </button>
    </Tooltip>
  );

  return (
    <div className={classes.list} data-folded={folded || undefined} data-sheet={sheet || undefined}>
      {TOOL_GROUPS.map(({ group, label }) => {
        const members = tools.filter(tool => tool.group === group);
        return members.length ? (
          <div key={group} role="group" aria-label={label} className={classes.group} data-group={group}>
            <div className={classes.heading} aria-hidden>
              {label}
            </div>
            <div className={classes.tools}>{members.map(button)}</div>
          </div>
        ) : null;
      })}
    </div>
  );
};

export default ToolList;
