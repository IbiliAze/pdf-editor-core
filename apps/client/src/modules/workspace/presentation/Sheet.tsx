////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { CloseButton } from '@mantine/core';
import { useWindowEvent } from '@mantine/hooks';
import { useId, type ReactNode } from 'react';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from '../application/editorStore';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { isElsewhere } from './useWindowEvents';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import glass from '../../../theme/glass.module.css';
import classes from './Sheet.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** A panel on a phone: it slides up over the document, which stays in sight and in use above it. */
const Sheet = ({ title, children }: { title: string; children: ReactNode }) => {
  const id = useId();
  const close = () => editor.get().openPanel(null);

  useWindowEvent('keydown', event => {
    // A dialog over it closes with the same key, and may be gone from the page by now. The key was pressed in it all the same.
    const isForAnother = isElsewhere(event.target) || document.querySelector('[role="dialog"], [role="menu"]') !== null;
    if (event.key === 'Escape' && !isForAnother) close();
  });

  return (
    <section aria-labelledby={id} className={`${classes.sheet} ${glass.overlay}`}>
      <div className={classes.head}>
        <h2 id={id} className={classes.title}>
          {title}
        </h2>
        <CloseButton size="lg" aria-label={`Close ${title}`} onClick={close} />
      </div>
      {children}
    </section>
  );
};

export default Sheet;
