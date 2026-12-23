////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useEffect } from 'react';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { commandFor } from '../application/commands';
import { dragTo, endDrag } from '../application/drag';
import { commitSession } from '../application/elements';
import { hasUnsavedWork } from '../application/unsaved';
////////////////////////////////////////////////////////////////////////////////////////??

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/** A menu or a dialog that has the focus takes the keys that are pressed in it. */
export const isElsewhere = (target: EventTarget | null): boolean => target instanceof Element && target.closest('[role="menu"], [role="dialog"]') !== null;

/** What the editor listens for wherever the pointer or the focus is: a drag that leaves its page, the shortcuts, and the tab being closed. */
export const useWindowEvents = (): void => {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const command = commandFor(event, isTyping(event.target));
      if (!command || event.defaultPrevented) return;
      // Nothing changes in the document behind a dialog. What the browser would do instead, such as finding words in the
      // page or making it larger, is held back all the same.
      const isBehind = isElsewhere(event.target) || document.querySelector('[aria-modal="true"]') !== null;
      if (!isBehind || event.metaKey || event.ctrlKey) event.preventDefault();
      if (!isBehind) command.run();
    };
    const onLeave = (event: BeforeUnloadEvent) => {
      // What is still being typed is in the document only once it is committed.
      commitSession();
      if (hasUnsavedWork()) event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointermove', dragTo);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    window.addEventListener('beforeunload', onLeave);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointermove', dragTo);
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
      window.removeEventListener('beforeunload', onLeave);
    };
  }, []);
};
