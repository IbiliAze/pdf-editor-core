////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Modal as MantineModal } from '@mantine/core';
import { useEffect, useState, type ReactNode } from 'react';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './Modal.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** The buttons, which stay in sight while what is above them scrolls. */
  footer?: ReactNode;
  width?: number;
}

/**
 * A dialog that is in the page for as long as it is open. Escape, its cross and a press beside it close it. It gives the
 * focus to whatever is marked `data-autofocus`, or else to its cross, and gives it back when it goes.
 */
export default function Modal({ title, onClose, children, footer, width = 420 }: Props) {
  const [before] = useState(() => document.activeElement);

  // Mantine gives the focus back to what had it when a dialog is closed, and not when it is taken away.
  useEffect(
    () => () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    },
    [before],
  );

  return (
    <MantineModal opened onClose={onClose} title={title} size={width} classNames={{ content: classes.dialog }}>
      <div className={classes.content}>{children}</div>
      {footer && <div className={classes.foot}>{footer}</div>}
    </MantineModal>
  );
}
