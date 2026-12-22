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

/** What the editor listens for wherever the pointer or the focus is: a drag that leaves its page, the shortcuts, and the tab being closed. */
export const useWindowEvents = (): void => {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const command = commandFor(event, isTyping(event.target));
      if (!command) return;
      event.preventDefault();
      command.run();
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
