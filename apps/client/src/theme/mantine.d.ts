////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { DefaultMantineColor, MantineColorsTuple } from '@mantine/core';
import type { SemanticName } from './tokens';
////////////////////////////////////////////////////////////////////////////////////////??

/** The design's colour names, for autocompletion. `palette.test.ts` keeps Mantine's own hues out of the components. */
type EditorColor = SemanticName | DefaultMantineColor;

declare module '@mantine/core' {
  export interface MantineThemeColorsOverride {
    colors: Record<EditorColor, MantineColorsTuple>;
  }
}
