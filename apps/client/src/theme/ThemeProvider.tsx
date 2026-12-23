'use client';

////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { MantineProvider, useComputedColorScheme } from '@mantine/core';
import { useLayoutEffect } from 'react';
import type { ReactNode } from 'react';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { applyAppearance, DEFAULT_SCHEME, schemeManager } from './appearance';
import { cssVariablesResolver } from './cssVariables';
import { theme } from './theme';
import { NEUTRALS } from './tokens';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Mantine with the editor's theme and its CSS variables, light until somebody chooses dark or to follow their device. It
 * is a client component because the theme holds functions (the colour resolver, the component classes), which cannot
 * cross from the server layout. The tests render it too, with `env="test"`, which turns Mantine's transitions and portals
 * off.
 */
const ThemeProvider = ({ children, env = 'default' }: ThemeProviderProps) => {
  // Lifecycle hooks
  useLayoutEffect(() => {
    // The head script has already shown the kept transparency and sidebar; this shows them again after React's second
    // mount in development, which resets <html> to the attributes it renders. In production it changes nothing.
    applyAppearance();
  }, []);

  // JSX
  return (
    <MantineProvider theme={theme} cssVariablesResolver={cssVariablesResolver} colorSchemeManager={schemeManager} defaultColorScheme={DEFAULT_SCHEME} env={env}>
      <BrowserColour />
      {children}
    </MantineProvider>
  );
};

/** Shows nothing. It keeps the colour of a phone's own bars that of the ground, in the theme that shows. */
const BrowserColour = () => {
  const scheme = useComputedColorScheme(DEFAULT_SCHEME);
  useLayoutEffect(() => document.querySelector('meta[name="theme-color"]')?.setAttribute('content', NEUTRALS[scheme].ground), [scheme]);
  return null;
};

interface ThemeProviderProps {
  env?: 'default' | 'test';
  children: ReactNode;
}

export default ThemeProvider;
