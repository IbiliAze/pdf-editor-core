////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
////////////////////////////////////////////////////////////////////////////////////?STORE
import StoreProvider from '../src/store/StoreProvider';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import '../src/styles.css';
////////////////////////////////////////////////////////////////////////////////////////??

export const metadata: Metadata = {
  title: 'PDF editor | Eight Mile PDF',
  description: 'Edit the text of a PDF, fill in forms, sign, redact and rearrange pages. Your file stays in your browser.',
  icons: { icon: '/app/eight-mile-pdf-favicon.png' },
  // The site's pages are what a search should find. The editor is where they lead.
  robots: { index: false },
};

const RootLayout = ({ children }: { children: ReactNode }) => (
  <html lang="en-GB">
    <body>
      <StoreProvider>{children}</StoreProvider>
    </body>
  </html>
);

export default RootLayout;
