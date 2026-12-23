////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { CloseButton, Tabs, Tooltip } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useEditor } from '../application/editorStore';
import { commitSession } from '../application/elements';
import { registry } from '../application/registry';
import { STYLE_PANEL } from '../application/editorStore';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import glass from '../../../theme/glass.module.css';
import classes from './SidePanel.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { stylesTyping } from './keepTyping';
////////////////////////////////////////////////////////////////////////////////////////??

/** The panels, one at a time, beside the document. */
const SidePanel = () => {
  const open = useEditor(s => s.panel);
  const openPanel = useEditor(s => s.openPanel);
  const hasDocument = useDocument(s => s.pages.length > 0);
  const { panels } = registry();
  if (!hasDocument || !panels.some(({ id }) => id === open)) return null;

  const change = (id: string | null) => {
    // Only the type of what is being typed can be changed while it is.
    if (id !== STYLE_PANEL) commitSession();
    openPanel(id);
  };

  return (
    <aside aria-label="Side panel" className={`${classes.panel} ${glass.surface}`}>
      {/* Find takes the focus as it opens, so the arrow keys only go along the tabs. Enter opens one. */}
      <Tabs value={open} onChange={change} activateTabWithKeyboard={false} className={classes.tabs}>
        <div className={classes.head}>
          <Tabs.List aria-label="Panels" {...stylesTyping}>
            {panels.map(({ id, label, icon: Icon }) => (
              <Tooltip key={id} label={label} openDelay={200} withArrow disabled={id === open}>
                <Tabs.Tab value={id} aria-label={label}>
                  {id === open ? label : <Icon size={18} aria-hidden />}
                </Tabs.Tab>
              </Tooltip>
            ))}
          </Tabs.List>
          <CloseButton aria-label="Close the panel" title="Close the panel" onClick={() => change(null)} />
        </div>
        {panels.map(({ id, Component }) => (
          <Tabs.Panel key={id} value={id} className={classes.body}>
            <Component />
          </Tabs.Panel>
        ))}
      </Tabs>
    </aside>
  );
};

export default SidePanel;
