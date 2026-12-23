////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { createIcon, icon } from '@eightmile/icons';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The editor's own icons, for the tools that `@eightmile/icons` has none for, drawn as its own are: on a grid of 24, in a
 * round line of 2, with a part that moves when its control is pointed at.
 */

/** A free line: it is drawn again. */
export const IconPen = createIcon(
  icon(m => (
    <path
      d="M3.5 17.5c1.6 -6.6 4.4 -11.6 6.3 -10.7c2.2 1.1 -3.4 9 -1.2 10.2c2 1.1 4.2 -6.4 6.2 -5.5c1.7 .8 -1.2 4.8 .5 5.6c1.3 .6 3 -.8 5.2 -2.6"
      {...m('draw')}
    />
  )),
  'pen',
  'dynamic',
);

/** The marker strokes along its line. */
export const IconHighlighter = createIcon(
  icon(m => (
    <>
      <g {...m('shake', { x: 0.8, r: 5, o: [8, 17] })}>
        <path d="M8.2 11.3L15.6 3.9a1.6 1.6 0 0 1 2.3 0l2.2 2.2a1.6 1.6 0 0 1 0 2.3L12.7 15.8z" />
        <path d="M8.2 11.3L7.3 14.4L5 16.7h4.3l.3 -.3l3.1 -.6" />
      </g>
      <path d="M4 20.5h16" />
    </>
  )),
  'highlighter',
  'dynamic',
);

/** The mark of a paragraph. */
export const IconParagraph = createIcon(
  icon(m => (
    <g {...m('hop', { y: -1.4 })}>
      <path d="M18.5 4.5H10a4.25 4.25 0 0 0 0 8.5h1.5" />
      <path d="M11.5 4.5v15M15.5 4.5v15" />
    </g>
  )),
  'paragraph',
  'dynamic',
);

/** The line under the letter is drawn again. */
export const IconUnderline = createIcon(
  icon(m => (
    <>
      <path d="M7 4.5v6a5 5 0 0 0 10 0v-6" />
      <path d="M5.5 19.5h13" {...m('draw')} />
    </>
  )),
  'underline',
  'dynamic',
);

/** The line through the letter is drawn again. */
export const IconStrikeOut = createIcon(
  icon(m => (
    <>
      <path d="M16.5 7.5c-.6 -1.9 -2.3 -3 -4.5 -3c-2.6 0 -4.4 1.4 -4.4 3.5c0 1.3 .7 2.4 2.1 3.1" />
      <path d="M7 16c.5 2.2 2.4 3.5 5 3.5c2.8 0 4.7 -1.4 4.7 -3.7c0 -.6 -.1 -1.1 -.3 -1.6" />
      <path d="M4 12h16" {...m('draw')} />
    </>
  )),
  'strikeout',
  'dynamic',
);

/** Swells a little. */
export const IconEllipse = createIcon(
  icon(m => <ellipse cx="12" cy="12" rx="8.5" ry="6" {...m('pop', { y: 0, s: 1.06 })} />),
  'ellipse',
  'dynamic',
);

/** A line of text under a black bar: gone. */
export const IconRedact = createIcon(
  icon(m => (
    <>
      <path d="M4 5h11M4 19h8" />
      <rect x="4" y="9.5" width="16" height="5" rx="1" fill="currentColor" {...m('pop', { y: 0, s: 1.05 })} />
    </>
  )),
  'redact',
  'dynamic',
);

/** A line of text under an empty bar: covered, and still there. */
export const IconWhiteout = createIcon(
  icon(m => (
    <>
      <path d="M4 5h11M4 19h8" />
      <rect x="4" y="9.5" width="16" height="5" rx="1" {...m('pop', { y: 0, s: 1.05 })} />
    </>
  )),
  'whiteout',
  'dynamic',
);

/** A rubber stamp comes down on its line. */
export const IconStamp = createIcon(
  icon(m => (
    <>
      <g {...m('hop', { y: 1.4 })}>
        <path d="M9.6 12.5v-2.2C9.6 9 8.2 8.2 8.2 6.4a3.8 3.8 0 0 1 7.6 0c0 1.8 -1.4 2.6 -1.4 3.9v2.2" />
        <path d="M6 12.5h12a2 2 0 0 1 2 2v2H4v-2a2 2 0 0 1 2 -2z" />
      </g>
      <path d="M5 20.5h14" />
    </>
  )),
  'stamp',
  'dynamic',
);

/** The two corners of a frame close in on what is to stay. */
export const IconCrop = createIcon(
  icon(m => (
    <>
      <path d="M7 2.5V15a2 2 0 0 0 2 2h12.5" {...m('shift', { x: 1.2, y: -1.2 })} />
      <path d="M2.5 7H15a2 2 0 0 1 2 2v12.5" {...m('shift', { x: -1.2, y: 1.2 })} />
    </>
  )),
  'crop',
  'dynamic',
);

/** A ruler is moved along what it measures. */
export const IconRuler = createIcon(
  icon(m => (
    <g {...m('shift', { x: 1.2, y: -1.2 })}>
      <g transform="rotate(-45 12 12)">
        <rect x="2" y="8" width="20" height="8" rx="1.5" />
        <path d="M6.5 8v3M10.2 8v4M13.8 8v3M17.5 8v4" />
      </g>
    </g>
  )),
  'ruler',
  'dynamic',
);

/** A line to write on, with the cursor in it. */
export const IconTextField = createIcon(
  icon(m => (
    <>
      <rect x="3" y="7" width="18" height="10" rx="2" />
      <path d="M7 10v4" {...m('shift', { x: 3 })} />
    </>
  )),
  'text-field',
  'dynamic',
);

/** The tick is set again. */
export const IconTickBox = createIcon(
  icon(m => (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M8 12.2l2.8 2.8L16 9.5" {...m('draw')} />
    </>
  )),
  'tick-box',
  'dynamic',
);

/** One of several. */
export const IconRadioButton = createIcon(
  icon(m => (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="3" fill="currentColor" {...m('pop', { y: 0, s: 1.15 })} />
    </>
  )),
  'radio-button',
  'dynamic',
);

/** A field that opens downwards. */
export const IconDropdown = createIcon(
  icon(m => (
    <>
      <rect x="3" y="7" width="18" height="10" rx="2" />
      <path d="M13 11l2 2l2 -2" {...m('shift', { y: 1 })} />
    </>
  )),
  'dropdown',
  'dynamic',
);

/** The panel on the right of the window. */
export const IconPanelRight = createIcon(
  icon(m => (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M15 4v16" {...m('shift', { x: -1.5 })} />
    </>
  )),
  'panel-right',
  'dynamic',
);
