////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useMantineColorScheme, type MantineColorScheme } from '@mantine/core';
import { useSyncExternalStore } from 'react';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { glassShown, setGlass, subscribeAppearance, type GlassLevel } from '../theme/appearance';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * How the editor looks in this browser, and the way to change it: the theme, which Mantine shows, and how much glass the
 * panes keep. `appearance.ts` keeps both for the next visit.
 */
export const useAppearance = (): Appearance => {
  // Hooks
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const glass = useSyncExternalStore(subscribeAppearance, glassShown, (): GlassLevel => 'full');

  return { scheme: colorScheme, setScheme: setColorScheme, glass, setGlass };
};

interface Appearance {
  scheme: MantineColorScheme;
  setScheme: (scheme: MantineColorScheme) => void;
  glass: GlassLevel;
  setGlass: (level: GlassLevel) => void;
}
