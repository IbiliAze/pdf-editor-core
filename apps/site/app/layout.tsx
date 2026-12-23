////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SIGNUP_SOURCE_MAX_CHARS, SITE_ORIGIN } from '@pdf-editor/contracts';
import { NEUTRALS } from '@pdf-editor/tokens';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { appearanceScript } from '../src/appearance';
import { FAVICON_PATH, LOGO_PATH } from '../src/site';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { siteCss } from '../src/theme/cssVariables';
import { eightMileSans } from '../src/theme/fonts';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import '../src/styles/global.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Arrival from '../src/components/Arrival';
import SiteFooter from '../src/components/SiteFooter';
import SiteHeader from '../src/components/SiteHeader';
////////////////////////////////////////////////////////////////////////////////////////??

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  icons: { icon: FAVICON_PATH, apple: LOGO_PATH },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  // Light, as the product opens. `appearance.ts` changes it with the theme.
  themeColor: NEUTRALS.light.ground,
};

/** What every page has: the design's variables and the kept theme before the first paint, a header and a footer. */
const RootLayout = ({ children }: { children: ReactNode }) => (
  // The script in the head sets attributes of its own here before React arrives.
  <html lang="en-GB" className={eightMileSans.variable} suppressHydrationWarning>
    <head>
      <style dangerouslySetInnerHTML={{ __html: siteCss() }} />
      <script dangerouslySetInnerHTML={{ __html: appearanceScript }} />
    </head>
    <body>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter />
      <Arrival maxChars={SIGNUP_SOURCE_MAX_CHARS} />
    </body>
  </html>
);

export default RootLayout;
