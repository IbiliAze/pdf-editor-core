////////////////////////////////////////////////////////////////////////////////??PACKAGES
import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import '@eightmile/icons/motion.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { ColorSchemeScript, mantineHtmlProps } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
////////////////////////////////////////////////////////////////////////////////////?STORE
import StoreProvider from '../src/store/StoreProvider';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { appearanceScript, DEFAULT_SCHEME, SCHEME_KEY } from '../src/theme/appearance';
import { eightMileSans } from '../src/theme/fonts';
import { NEUTRALS } from '../src/theme/tokens';
import ThemeProvider from '../src/theme/ThemeProvider';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import '../src/theme/global.css';
import '../src/theme/corners.css';
////////////////////////////////////////////////////////////////////////////////////////??

export const metadata: Metadata = {
  title: 'PDF editor | Eight Mile PDF',
  description: 'Edit the text of a PDF, fill in forms, sign, redact and rearrange pages. Your file stays in your browser.',
  icons: { icon: '/app/eight-mile-pdf-favicon.png' },
  // The site's pages are what a search should find. The editor is where they lead.
  robots: { index: false },
};

/** The page runs under a phone's rounded corners and home indicator, and its bars keep clear of them. */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: NEUTRALS[DEFAULT_SCHEME].ground,
};

const RootLayout = ({ children }: { children: ReactNode }) => (
  <html lang="en-GB" className={eightMileSans.variable} {...mantineHtmlProps}>
    <head>
      <ColorSchemeScript defaultColorScheme={DEFAULT_SCHEME} localStorageKey={SCHEME_KEY} />
      {/* The kept transparency and folded sidebar, on <html> before the first paint. */}
      <script dangerouslySetInnerHTML={{ __html: appearanceScript }} />
    </head>
    <body>
      <ThemeProvider>
        <Notifications position="top-center" />
        <StoreProvider>{children}</StoreProvider>
      </ThemeProvider>
    </body>
  </html>
);

export default RootLayout;
