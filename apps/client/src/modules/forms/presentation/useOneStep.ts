////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useRef } from 'react';
////////////////////////////////////////////////////////////////////////////////////////??

/** What is typed in one field of a panel is one step to undo, from the first letter until the focus leaves. */
export const useOneStep = (): { isNew: () => boolean; onBlur: () => void } => {
  const hasBegun = useRef(false);
  return {
    isNew: () => {
      const isFirst = !hasBegun.current;
      hasBegun.current = true;
      return isFirst;
    },
    onBlur: () => {
      hasBegun.current = false;
    },
  };
};
