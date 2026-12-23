////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useEffect, useReducer } from 'react';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Draws again once a typeface has arrived. Text that was measured before was measured in whatever stood in for it, and so
 * the box around it has another size than the text has now.
 */
export const useFontsLoaded = (): void => {
  const [, drawAgain] = useReducer((times: number) => times + 1, 0);
  useEffect(() => {
    // A test has no typefaces to wait for.
    const { fonts } = document as { fonts?: FontFaceSet };
    fonts?.addEventListener('loadingdone', drawAgain);
    return () => fonts?.removeEventListener('loadingdone', drawAgain);
  }, []);
};
