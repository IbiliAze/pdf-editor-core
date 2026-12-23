////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ActionIcon, Menu } from '@mantine/core';
import { IconArrowsMaximize, IconMinus, IconPlus } from '@eightmile/icons/dynamic';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { runCommand } from '../application/commands';
import { useEditor } from '../application/editorStore';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './ZoomControls.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** The sizes worth going to at once. The steps between them are the buttons'. */
const SIZES = [0.5, 0.75, 1, 1.5, 2, 4];

const percent = (zoom: number): string => `${Math.round(zoom * 100)}%`;

const ZoomControls = () => {
  const zoom = useEditor(s => s.zoom);
  const setZoom = useEditor(s => s.setZoom);
  const isFitted = useEditor(s => s.fitMode === 'width');
  const hasDocument = useDocument(s => s.pages.length > 0);

  return (
    <div role="group" aria-label="Zoom" className={classes.zoom}>
      <ActionIcon aria-label="Zoom out" title="Zoom out" disabled={!hasDocument} onClick={() => runCommand('zoom-out')}>
        <IconMinus size={18} aria-hidden />
      </ActionIcon>
      <Menu position="bottom" width={150}>
        <Menu.Target>
          <button type="button" className={classes.level} disabled={!hasDocument} title="Choose a size">
            {percent(zoom)}
          </button>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item leftSection={<IconArrowsMaximize size={16} aria-hidden />} aria-current={isFitted || undefined} onClick={() => runCommand('fit')}>
            Fit
          </Menu.Item>
          <Menu.Divider />
          {SIZES.map(size => (
            <Menu.Item key={size} aria-current={(!isFitted && zoom === size) || undefined} onClick={() => setZoom(size)}>
              {percent(size)}
            </Menu.Item>
          ))}
        </Menu.Dropdown>
      </Menu>
      <ActionIcon aria-label="Zoom in" title="Zoom in" disabled={!hasDocument} onClick={() => runCommand('zoom-in')}>
        <IconPlus size={18} aria-hidden />
      </ActionIcon>
    </div>
  );
};

export default ZoomControls;
