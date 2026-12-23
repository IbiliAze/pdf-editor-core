////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button } from '@mantine/core';
import { IconFolder, IconSearch, IconTool } from '@eightmile/icons/dynamic';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { runCommand } from '../application/commands';
import { STYLE_PANEL, TOOLS_PANEL, useEditor } from '../application/editorStore';
import { commitSession } from '../application/elements';
import { registry } from '../application/registry';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import glass from '../../../theme/glass.module.css';
import classes from './PhonePanels.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Foot from './Foot';
import PanelBody from './PanelBody';
import Sheet from './Sheet';
import ToolList from './ToolList';
import ZoomControls from './ZoomControls';
import { stylesTyping } from './keepTyping';
////////////////////////////////////////////////////////////////////////////////////////??

/** What the sidebar and the top bar hold in a wide window. */
const Tools = ({ onOpen }: { onOpen: () => void }) => {
  const openPanel = useEditor(s => s.openPanel);
  return (
    <Sheet title="Tools">
      <PanelBody>
        <div className={classes.document}>
          <Button size="xs" variant="default" leftSection={<IconFolder size={18} aria-hidden />} onClick={onOpen}>
            Open
          </Button>
          <ZoomControls />
        </div>
        <Button
          size="xs"
          variant="default"
          fullWidth
          flex="none"
          leftSection={<IconSearch size={18} aria-hidden />}
          aria-haspopup="dialog"
          onClick={() => runCommand('palette')}
        >
          Find a command
        </Button>
        <ToolList sheet onChosen={() => openPanel(null)} />
        <Foot />
      </PanelBody>
    </Sheet>
  );
};

/** On a phone: a capsule at a thumb's height, and the sheet that each of its tabs opens. */
const PhonePanels = ({ onOpen }: { onOpen: () => void }) => {
  const open = useEditor(s => s.panel);
  const openPanel = useEditor(s => s.openPanel);
  const hasDocument = useDocument(s => s.pages.length > 0);
  const { panels } = registry();
  const shown = hasDocument ? panels.find(({ id }) => id === open) : undefined;
  const tabs = [{ id: TOOLS_PANEL, label: 'Tools', icon: IconTool }, ...panels];

  const press = (id: string) => {
    if (id !== STYLE_PANEL) commitSession();
    openPanel(open === id ? null : id);
  };

  return (
    <>
      {open === TOOLS_PANEL && <Tools onOpen={onOpen} />}
      {shown && (
        <Sheet title={shown.label}>
          <shown.Component />
        </Sheet>
      )}
      <div className={classes.dock}>
        <nav aria-label="Tools and panels" className={`${classes.bar} ${glass.capsule}`} {...stylesTyping}>
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={classes.tab}
              aria-expanded={open === id}
              disabled={!hasDocument && id !== TOOLS_PANEL}
              onClick={() => press(id)}
            >
              <Icon size={21} aria-hidden />
              <span className={classes.label}>{label}</span>
            </button>
          ))}
        </nav>
      </div>
    </>
  );
};

export default PhonePanels;
