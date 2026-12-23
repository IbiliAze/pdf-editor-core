////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useMediaQuery } from '@mantine/hooks';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { NARROW } from '../application/view';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Whether the window is a phone's or a small tablet's, where the tools and panels are sheets over the document and not
 * beside it. The editor is drawn in the browser alone, so it is known from the first render.
 */
export const useNarrow = (): boolean => useMediaQuery(NARROW, false, { getInitialValueInEffect: false });

/** From here on the panel stands open beside a page that is still shown at a comfortable size. */
const ROOMY_PX = 1_200;

export const isRoomy = (): boolean => window.innerWidth >= ROOMY_PX;
