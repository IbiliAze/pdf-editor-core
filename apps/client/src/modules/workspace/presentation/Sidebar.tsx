////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ActionIcon } from '@mantine/core';
import { IconLayoutSidebarLeftCollapse, IconLayoutSidebarLeftExpand } from '@eightmile/icons/dynamic';
import { useLayoutEffect, useRef } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { useSidebarRail } from '../../../hooks/useSidebarRail';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import glass from '../../../theme/glass.module.css';
import classes from './Sidebar.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Brand from './Brand';
import Foot from './Foot';
import ToolList from './ToolList';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The tools, beside the document. It folds to a rail of icons, which this browser remembers. In the rail every label
 * stays in the page for a screen reader, and a tooltip shows it to the eye.
 *
 * The open sidebar has its fold button beside the name. The rail has no room there, so it has one under the mark, and
 * folding from the keyboard hands the focus from the one to the other.
 */
const Sidebar = () => {
  const [folded, setFolded] = useSidebarRail();
  const hasDocument = useDocument(s => s.pages.length > 0);
  const foldRef = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);

  const fold = () => {
    refocus.current = document.activeElement === foldRef.current;
    setFolded(!folded);
  };

  useLayoutEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    foldRef.current?.focus({ preventScroll: true });
  }, [folded]);

  const Icon = folded ? IconLayoutSidebarLeftExpand : IconLayoutSidebarLeftCollapse;
  return (
    <aside aria-label="Tools" className={`${classes.sidebar} ${glass.surface}`} data-folded={folded || undefined}>
      <div className={classes.head}>
        <Brand mark={folded} />
        <ActionIcon
          key={String(folded)}
          ref={foldRef}
          aria-label={folded ? 'Open the sidebar' : 'Fold the sidebar'}
          title={folded ? 'Open the sidebar' : 'Fold the sidebar'}
          aria-expanded={!folded}
          onClick={fold}
        >
          <Icon size={20} aria-hidden />
        </ActionIcon>
      </div>
      {/* It scrolls in a low window, and until a document is open there is no tool in it that the keyboard could reach. */}
      <div className={classes.tools} {...(!hasDocument && { tabIndex: 0, role: 'group', 'aria-label': 'List of tools' })}>
        <ToolList folded={folded} />
      </div>
      <div className={classes.foot}>
        <Foot folded={folded} />
      </div>
    </aside>
  );
};

export default Sidebar;
