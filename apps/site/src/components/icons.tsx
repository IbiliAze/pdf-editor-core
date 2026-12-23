////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { createIcon, icon } from '@eightmile/icons';
////////////////////////////////////////////////////////////////////////////////////////??

/** The editor's mark of its Redact tool, which `@eightmile/icons` has none for: a line of text under a black bar. */
export const IconRedact = createIcon(
  icon(() => (
    <>
      <path d="M4 5h11M4 19h8" />
      <rect x="4" y="9.5" width="16" height="5" rx="1" fill="currentColor" />
    </>
  )),
  'redact',
  'static',
);
