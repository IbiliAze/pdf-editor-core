////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ActionIcon, Button } from '@mantine/core';
import { IconArrowBackUp, IconArrowForwardUp, IconDownload, IconFolder, IconSearch } from '@eightmile/icons/dynamic';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { runCommand } from '../application/commands';
import { useEditor } from '../application/editorStore';
import { registry } from '../application/registry';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import glass from '../../../theme/glass.module.css';
import classes from './TopBar.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { IconPanelRight } from '../../../components/icons';
import Brand from './Brand';
import Shortcut, { shortcutOf } from './Shortcut';
import ZoomControls from './ZoomControls';
import { stylesTyping } from './keepTyping';
////////////////////////////////////////////////////////////////////////////////////////??

const counted = (n: number, what: string): string => `${n} ${what}${n === 1 ? '' : 's'}`;

/** What the document is called, and how much of it there is. */
const DocumentName = () => {
  const name = useDocument(s => s.fileName || 'Untitled');
  const pages = useDocument(s => s.pages.length);
  const edits = useDocument(s => s.elements.length + Object.keys(s.formValues).length + registry().editsIn(s.parts));
  return (
    <div className={classes.document}>
      <h1 className={classes.name} title={name}>
        {name}
      </h1>
      <span className={classes.counts}>
        {counted(pages, 'page')} · {counted(edits, 'edit')}
      </span>
    </div>
  );
};

const Steps = () => {
  const canUndo = useDocument(s => s.past.length > 0);
  const canRedo = useDocument(s => s.future.length > 0);
  return (
    <div role="group" aria-label="Changes" className={classes.group}>
      <ActionIcon aria-label="Undo" title="Undo" disabled={!canUndo} onClick={() => runCommand('undo')}>
        <IconArrowBackUp size={19} aria-hidden />
      </ActionIcon>
      <ActionIcon aria-label="Redo" title="Redo" disabled={!canRedo} onClick={() => runCommand('redo')}>
        <IconArrowForwardUp size={19} aria-hidden />
      </ActionIcon>
    </div>
  );
};

const PanelToggle = () => {
  const panel = useEditor(s => s.panel);
  const lastPanel = useEditor(s => s.lastPanel);
  const openPanel = useEditor(s => s.openPanel);
  return (
    <ActionIcon {...stylesTyping} aria-label="Side panel" title="Side panel" aria-pressed={panel !== null} onClick={() => openPanel(panel ? null : lastPanel)}>
      <IconPanelRight size={19} aria-hidden />
    </ActionIcon>
  );
};

/** Quiet, because whoever knows the keys needs no button. It is how the others learn of them. */
const CommandsButton = () => (
  <Button
    size="xs"
    variant="subtle"
    color="gray"
    classNames={{ root: classes.commands, section: classes.commandsSection, label: classes.commandsLabel }}
    leftSection={<IconSearch size={17} aria-hidden />}
    rightSection={<Shortcut keys="mod+k" />}
    aria-label="Commands"
    aria-haspopup="dialog"
    title="Find a command, a tool or a panel by its name"
    {...shortcutOf('mod+k')}
    onClick={() => runCommand('palette')}
  >
    Commands
  </Button>
);

/** What is done with the document as a whole. The pages scroll on under it, so it is glass. */
const TopBar = ({ narrow, onOpen }: { narrow: boolean; onOpen: () => void }) => {
  const hasDocument = useDocument(s => s.pages.length > 0);

  if (narrow)
    return (
      <header className={`${classes.bar} ${classes.narrow} ${glass.chrome}`}>
        <Brand mark={hasDocument} />
        {hasDocument && (
          <>
            <DocumentName />
            <Steps />
            <ActionIcon variant="filled" color="brand" size={40} aria-label="Download PDF" onClick={() => runCommand('download')}>
              <IconDownload size={20} aria-hidden />
            </ActionIcon>
          </>
        )}
      </header>
    );

  // Without a document there is one thing to do, and the desk says what.
  if (!hasDocument) return null;
  return (
    <header className={`${classes.bar} ${glass.chrome}`}>
      <Button size="xs" variant="subtle" color="gray" className={classes.open} leftSection={<IconFolder size={18} aria-hidden />} onClick={onOpen}>
        Open
      </Button>
      <DocumentName />
      <CommandsButton />
      <Steps />
      <ZoomControls />
      <PanelToggle />
      <Button size="xs" leftSection={<IconDownload size={18} aria-hidden />} className={classes.download} onClick={() => runCommand('download')}>
        Download PDF
      </Button>
    </header>
  );
};

export default TopBar;
