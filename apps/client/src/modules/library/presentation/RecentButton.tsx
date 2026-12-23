////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ActionIcon, Button, Tooltip } from '@mantine/core';
import { IconHistory } from '@eightmile/icons/dynamic';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
import { runCommand } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './RecentButton.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** The way to the recent documents while one is open. Before that they are on the desk. */
const RecentButton = ({ folded }: { folded: boolean }) => {
  const isOpen = useDocument(s => s.pages.length > 0);
  if (!isOpen) return null;
  const open = () => runCommand('recent-documents');
  return folded ? (
    <Tooltip label="Recent documents" position="right" withArrow openDelay={200}>
      <ActionIcon aria-label="Recent documents" aria-haspopup="dialog" style={{ alignSelf: 'center' }} onClick={open}>
        <IconHistory size={20} aria-hidden />
      </ActionIcon>
    </Tooltip>
  ) : (
    <Button
      size="sm"
      variant="subtle"
      color="gray"
      justify="flex-start"
      fullWidth
      aria-haspopup="dialog"
      className={classes.button}
      leftSection={<IconHistory size={20} aria-hidden />}
      onClick={open}
    >
      Recent documents
    </Button>
  );
};

export default RecentButton;
