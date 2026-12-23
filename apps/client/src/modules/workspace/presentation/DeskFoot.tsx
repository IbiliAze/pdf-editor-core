////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { ReactNode } from 'react';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useEditor } from '../application/editorStore';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './DeskFoot.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** The place over the foot of the desk, in the middle of what an open panel leaves of it: for what a tool has to say or to ask. */
const DeskFoot = ({ children, role }: { children: ReactNode; role?: 'status' }) => {
  const isBeside = useEditor(s => s.panel !== null);
  return (
    <div role={role} className={classes.place} data-beside={isBeside || undefined}>
      {children}
    </div>
  );
};

export default DeskFoot;
