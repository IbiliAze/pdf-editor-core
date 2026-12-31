/**
 * Every value of Eight Mile PDF's design, once, as plain values: the greys, the amber, the blue, the three signals, the
 * marks on a page, the glass, the shapes, the type and the motion. Nothing here imports Mantine or React. The editor
 * (`apps/client/src/theme`) turns it into CSS variables and Mantine's theme, the site (`apps/site/src/theme`) into the CSS
 * it inlines.
 *
 * The light colours are 0.x's own. Those that fell short of WCAG AA as text are the same hue, moved in lightness until
 * they pass 4.5:1 on every surface they are used on; the dark ones are new, from the same hues. `tokens.test.ts` holds
 * both.
 *
 * The glass, the corners, the radii and the motion are the Eight Mile family's, as megalife-core draws them.
 */

export type Scheme = 'light' | 'dark';

export const SCHEMES: readonly Scheme[] = ['light', 'dark'];

export interface Neutrals {
  /** The page, under everything, and the desk a document lies on. */
  ground: string;
  /** Cards, panels and fields. */
  raised: string;
  /** A quiet surface on either: code, table heads, an idle tab. */
  muted: string;
  text: string;
  /** Secondary text. */
  text2: string;
  /** Hints, times and placeholders. */
  dim: string;
  /** Dividers and the rims of cards. Decorative. */
  hairline: string;
  /** The outline of a field or an outlined button. */
  edge: string;
}

export const NEUTRALS: Record<Scheme, Neutrals> = {
  light: { ground: '#E5E7EE', raised: '#FFFFFF', muted: '#F1F2F7', text: '#1F2937', text2: '#4B5563', dim: '#5B6472', hairline: '#E2E4EC', edge: '#D8DAE3' },
  dark: { ground: '#14161C', raised: '#1D2028', muted: '#262A34', text: '#EEF0F5', text2: '#B3B9C6', dim: '#969EAE', hairline: '#2D313C', edge: '#3D4250' },
};

/**
 * Brand, the amber, is for the one main action of a view, links and the chosen tool. Accent, the blue, is for what is
 * chosen or found inside a document, where amber already means something else. The signals say how something went, never
 * decoration.
 */
export const SEMANTIC_NAMES = ['brand', 'accent', 'positive', 'negative', 'warning'] as const;

export type SemanticName = (typeof SEMANTIC_NAMES)[number];

export interface SemanticTokens {
  fill: string;
  fillHover: string;
  /** Text and icons on the fill. */
  onFill: string;
  /** The colour as text, on any surface and on its own wash. */
  ink: string;
  wash: string;
}

export const SEMANTIC: Record<Scheme, Record<SemanticName, SemanticTokens>> = {
  light: {
    brand: { fill: '#FFA800', fillHover: '#F09B00', onFill: '#2B1D00', ink: '#92400E', wash: '#FFF4E0' },
    accent: { fill: '#2563EB', fillHover: '#1D4ED8', onFill: '#FFFFFF', ink: '#1D4ED8', wash: '#EFF6FF' },
    positive: { fill: '#15803D', fillHover: '#166534', onFill: '#FFFFFF', ink: '#166534', wash: '#F0FDF4' },
    negative: { fill: '#DC2626', fillHover: '#B91C1C', onFill: '#FFFFFF', ink: '#B91C1C', wash: '#FEF2F2' },
    warning: { fill: '#F97316', fillHover: '#EA6A10', onFill: '#2B1000', ink: '#9A3412', wash: '#FFF7ED' },
  },
  dark: {
    brand: { fill: '#FFA800', fillHover: '#FFB938', onFill: '#2B1D00', ink: '#FFC04D', wash: '#3A2A08' },
    accent: { fill: '#7CA6FF', fillHover: '#9ABBFF', onFill: '#0A1430', ink: '#93B5FF', wash: '#182648' },
    positive: { fill: '#45C476', fillHover: '#63D28E', onFill: '#06200F', ink: '#5BD48A', wash: '#0E3320' },
    negative: { fill: '#F87171', fillHover: '#FB8F8F', onFill: '#2A0808', ink: '#FA9292', wash: '#451A1C' },
    warning: { fill: '#FB923C', fillHover: '#FDA75F', onFill: '#2B1000', ink: '#FDA560', wash: '#41210A' },
  },
};

/**
 * The ring around what the keyboard is on. The amber itself is 1.9:1 on white, which nobody could see, so the ring is a
 * darker one in light. 3:1 or more on every surface, and on a page.
 */
export const FOCUS: Record<Scheme, string> = { light: '#B45309', dark: '#FFC04D' };

/** Mantine's own names that land on a signal, so its error styling and any stray `red` or `blue` read the tokens. */
export const SEMANTIC_ALIASES = { red: 'negative', green: 'positive', yellow: 'warning', blue: 'accent' } as const satisfies Record<string, SemanticName>;

/** Mantine's ten-shade ramps, light to dark, in the same hues. */
export const RAMPS = {
  gray: ['#F7F8FB', '#F1F2F7', '#E5E7EE', '#D8DAE3', '#C3C7D4', '#8891A0', '#6B7280', '#4B5563', '#1F2937', '#111827'],
  dark: ['#EEF0F5', '#C9CEDA', '#B3B9C6', '#969EAE', '#4B5160', '#3D4250', '#2D313C', '#1D2028', '#14161C', '#0C0D11'],
  brand: ['#FFF8E9', '#FFF0D0', '#FFE0A3', '#FFD07A', '#FFBC3D', '#FFA800', '#F09B00', '#B45309', '#92400E', '#6B2F0A'],
  accent: ['#EFF6FF', '#DBEAFE', '#BFDBFE', '#93C5FD', '#60A5FA', '#3B82F6', '#2563EB', '#1D4ED8', '#1E40AF', '#1E3A8A'],
  positive: ['#F0FDF4', '#DCFCE7', '#BBF7D0', '#86EFAC', '#4ADE80', '#22C55E', '#16A34A', '#15803D', '#166534', '#14532D'],
  negative: ['#FEF2F2', '#FEE2E2', '#FECACA', '#FCA5A5', '#F87171', '#EF4444', '#DC2626', '#B91C1C', '#991B1B', '#7F1D1D'],
  warning: ['#FFF7ED', '#FFEDD5', '#FED7AA', '#FDBA74', '#FB923C', '#F97316', '#EA580C', '#C2410C', '#9A3412', '#7C2D12'],
} as const;

/**
 * What the editor draws over a page: outlines, handles, washes. The page is somebody's document and stays white in the
 * dark too, so these have one value each and no scheme. `#RRGGBBAA` where what lies under a mark must still be read.
 *
 * They are the editor's own marks and never part of the file. A colour that is put into the document is the document's,
 * and lives with the tool that puts it there.
 */
export const CANVAS = {
  page: '#FFFFFF',
  /** What is selected, the handles on it, and the line of text being typed in. */
  selection: '#FFA800',
  handleRim: '#FFFFFF',
  selectionGlow: '#FFA800F2',
  lineHover: '#E69600BF',
  lineWash: '#FFA80014',
  /** Over the words a text box is being typed on top of. */
  veil: '#FFFFFFD9',
  /** A paragraph, as against a line. */
  block: '#2563EB',
  blockHover: '#2563EBBF',
  blockWash: '#3B82F614',
  /** Dragging a rectangle around things. */
  marquee: '#4F46E5',
  marqueeWash: '#4F46E51A',
  /** The fields of a form. */
  field: '#2563EB73',
  fieldWash: '#BFDBFE47',
  fieldTicked: '#BFDBFE80',
  /** What Find found, and the one it is at. */
  match: '#2563EBB3',
  matchWash: '#3B82F638',
  matchCurrent: '#D97706',
  matchCurrentWash: '#FFA80073',
  link: '#2563EBBF',
  linkWash: '#3B82F61A',
  /** Marked to be removed: the colour of the block that will be there. */
  redaction: '#111827',
  redactionRim: '#DC2626',
  /** Comparing two documents: what the earlier one has at a change, and what the later one has. */
  earlier: '#C2410C',
  earlierWash: '#EA580C26',
  later: '#1D4ED8',
  laterWash: '#3B82F62E',
} as const;

export type CanvasMark = keyof typeof CANVAS;

export const SHADOW_SIZES = ['xs', 'sm', 'md', 'lg', 'xl'] as const;

export type ShadowSize = (typeof SHADOW_SIZES)[number];

/** One layer of a shadow, always black and straight down: [y offset px, blur px, opacity]. */
export type ShadowLayer = readonly [y: number, blur: number, opacity: number];

/** Soft in light. In dark the layers are deeper, since a shadow on near-black needs more to show. */
export const SHADOWS: Record<Scheme, Record<ShadowSize, readonly ShadowLayer[]>> = {
  light: { xs: [[1, 2, 0.04]], sm: [[1, 2, 0.05], [2, 8, 0.06]], md: [[2, 4, 0.05], [8, 20, 0.1]], lg: [[4, 8, 0.06], [16, 36, 0.14]], xl: [[8, 16, 0.08], [32, 64, 0.2]] },
  dark: { xs: [[1, 2, 0.3]], sm: [[1, 2, 0.24], [4, 16, 0.2]], md: [[2, 4, 0.24], [10, 28, 0.28]], lg: [[4, 8, 0.24], [18, 40, 0.34]], xl: [[8, 16, 0.28], [28, 64, 0.42]] },
};

/** The glass materials, from most to least see-through. */
export const GLASS_TIERS = ['surface', 'chrome', 'raised', 'overlay'] as const;

export type GlassTier = (typeof GLASS_TIERS)[number];

/** The roles text can take, from strongest to faintest. */
export type TextRole = 'text' | 'text2' | 'dim';

export interface GlassMaterial {
  /** How much of the pane's colour (`raised`) the pane keeps. */
  opacity: Record<Scheme, number>;
  /** The scheme's light blur, its full one, or none. */
  blur: 'none' | 'minimal' | 'full';
  /** The greys it may carry, and the colours it may carry as text: a test measures each one over the worst that can be behind it. */
  text: readonly TextRole[];
  signals: readonly SemanticName[];
  /** What it casts, or nothing: in dark the rim alone sets off what rests on the page. */
  shadow: Record<Scheme, ShadowSize | null>;
}

/**
 * Where each material goes: surface on the sidebar, the right-hand panel and cards; chrome on the top bar, a phone's bars
 * and the site's header; raised on menus, popovers and toasts; overlay on dialogs and the sign-in card.
 *
 * Surface has no blur. It lies beside large canvases that change with every scroll, and a blur is drawn again each time.
 */
export const GLASS: Record<GlassTier, GlassMaterial> = {
  surface: { opacity: { light: 0.72, dark: 0.62 }, blur: 'none', text: ['text', 'text2', 'dim'], signals: SEMANTIC_NAMES, shadow: { light: 'xs', dark: null } },
  chrome: { opacity: { light: 0.9, dark: 0.88 }, blur: 'full', text: ['text', 'text2'], signals: ['brand'], shadow: { light: 'sm', dark: 'sm' } },
  raised: { opacity: { light: 0.94, dark: 0.92 }, blur: 'minimal', text: ['text', 'text2'], signals: ['brand', 'negative'], shadow: { light: 'md', dark: 'md' } },
  overlay: { opacity: { light: 0.95, dark: 0.93 }, blur: 'full', text: ['text', 'text2'], signals: SEMANTIC_NAMES, shadow: { light: 'xl', dark: 'xl' } },
};

/** The blur, as CSS `blur()` takes it in px, and how much it saturates. */
export const GLASS_BLUR: Record<Scheme, { full: number; minimal: number; saturate: number }> = {
  light: { full: 12, minimal: 8, saturate: 1.15 },
  dark: { full: 24, minimal: 16, saturate: 1.5 },
};

/** Transparency "Reduced": every pane nearly opaque, under a light blur. "Off" is the pane's own solid colour. */
export const GLASS_REDUCED = { opacity: 0.97, blur: 8 } as const;

/**
 * The finish of a pane, as `#RRGGBBAA`: its rim in the scheme's text colour, even on all four sides; the light that rim
 * catches at the top left corner (`glint`) and, less, at the bottom right (`glintFar`); and the faint light down a pane
 * that rests on the page (`sheen`), which a light page has no use for. The numbers are the `glass-borders` skill's.
 */
export const GLASS_FINISH: Record<Scheme, { rim: string; glint: string; glintFar: string; sheen: string }> = {
  light: { rim: '#1F29371A', glint: '#FFFFFFCC', glintFar: '#FFFFFF66', sheen: '#FFFFFF00' },
  dark: { rim: '#EEF0F51F', glint: '#FFFFFF24', glintFar: '#FFFFFF0F', sheen: '#FFFFFF08' },
};

/** How far a glint reaches from its corner, in px. */
export const GLINT_REACH = 48;

/** Behind a dialog: black at this opacity, never blurred. */
export const BACKDROP_OPACITY = 0.35;

/**
 * Two faint, still lights in the brand's amber behind the site's pages and the account pages, so a see-through pane has
 * something to show. Never behind a document. Where the two overlap is the worst ground text can meet, and the contrast
 * tests count it.
 */
export const GLOW: Record<Scheme, { tone: string; peak: number; lights: number }> = {
  light: { tone: SEMANTIC.light.brand.fill, peak: 0.03, lights: 2 },
  dark: { tone: SEMANTIC.dark.brand.fill, peak: 0.04, lights: 2 },
};

/**
 * Mantine's xs to xl in px: 6 for a checkbox or a word of code, 10 for what sits inside a card, 14 for a card, a menu or
 * a field of several lines, 20 for a dialog and the sidebar, and 28, which rounds every control up to 56px tall
 * completely. Controls are pills: 28 is the theme's default. Then a full round. A page of a document has square corners.
 */
export const RADIUS = { xs: 6, sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;

/**
 * A rounded rectangle has Apple's continuous corner, which eases into the straight edge where a quarter circle meets it
 * abruptly. CSS draws it as `corner-shape: superellipse(1.4)` with every radius grown by `scale`; a corner keeps its
 * visual size. Pills and circles stay round. A browser that does not know `corner-shape` (Safari and Firefox, for now)
 * draws plain arcs at the radii above. The numbers were measured in the `continuous-corners` skill.
 */
export const CORNER = { shape: 'superellipse(1.4)', scale: 1.25 } as const;

/**
 * Sizes in px. The sidebar floats `inset` from the window's edges and folds to the rail; the panel on the right holds the
 * pages, the style of what is selected, Find and the document. A phone's tab bar is a capsule, `edgeGap` from its sides,
 * and from the foot where a home indicator cushions it; `plainGap` from the foot on a phone with a home button.
 */
export const LAYOUT = {
  column: 1_152,
  prose: 720,
  topBar: 56,
  sidebar: 240,
  rail: 64,
  panel: 300,
  inset: 8,
  tabBar: { height: 61, edgeGap: 21, plainGap: 16 },
  gutter: 20,
} as const;

/** Durations in ms and easings as cubic-bézier control points. `arrive` is for what opens, folds or slides in. */
export const MOTION = { quick: 120, base: 200, arrive: 280, easeOut: [0.2, 0.8, 0.2, 1], easeInOut: [0.4, 0, 0.2, 1] } as const;

/**
 * Eight Mile Sans, the family's own typeface, served from here as one file; `sans` is what draws the page until it has
 * arrived, and any letter it lacks. Sizes in px, line heights as multipliers.
 */
export const TYPE = {
  family: 'Eight Mile Sans',
  sans: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  mono: "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace",
  sizes: { xs: 12, sm: 14, md: 16, lg: 18, xl: 20 },
  lineHeights: { xs: 1.4, sm: 1.5, md: 1.55, lg: 1.6, xl: 1.65 },
  headings: {
    h1: { size: 30, lineHeight: 1.2 },
    h2: { size: 24, lineHeight: 1.25 },
    h3: { size: 18, lineHeight: 1.35 },
    h4: { size: 15, lineHeight: 1.4 },
  },
  weights: { regular: 400, medium: 500, semibold: 600 },
} as const;
