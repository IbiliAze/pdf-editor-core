////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { createTheme } from '@mantine/core';
import type { NotificationsFactory } from '@mantine/notifications';
import type {
  ActionIconFactory,
  AlertFactory,
  ButtonFactory,
  CheckboxFactory,
  ExtendComponent,
  FactoryPayload,
  InputFactory,
  InputWrapperFactory,
  LoaderFactory,
  MenuFactory,
  ModalFactory,
  NotificationFactory,
  NumberInputFactory,
  PaperFactory,
  PasswordInputFactory,
  SegmentedControlFactory,
  SliderFactory,
  TabsFactory,
} from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { BACKDROP_OPACITY, NEUTRALS, RADIUS, RAMPS, TYPE } from './tokens';
import { variantColorResolver } from './variantColors';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './components.module.css';
import glass from './glass.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** Eight Mile Sans by the variable `fonts.ts` declares, so the theme stays importable where next/font is not (the tests). */
const FONT_STACK = `var(--font-eight-mile-sans), ${TYPE.sans}`;

/** A radius in px, grown by the corner scale: 1 until corners.css raises it to 1.25 under `@supports`. */
const corner = (value: number): string => `calc(${value}px * var(--pdf-corner-scale, 1))`;

const rem = (value: number): string => `${value / 16}rem`;

/**
 * Types one component's entry the way `Paper.extend(...)` does, without importing the component. Calling `X.extend`
 * needs the component itself, and the theme sits in the root layout, so every page would ship Modal, Menu, Slider and
 * the rest whether it used them or not.
 */
const extend = <Payload extends FactoryPayload>(input: ExtendComponent<Payload>): ExtendComponent<Payload> => input;

/**
 * The editor's one theme, light and dark, in this product's own colours and the family's glass (ADR-0009). The values
 * come from `tokens.ts`; the CSS variables that carry them per scheme come from `cssVariables.ts`, so this file needs
 * `ThemeProvider` to work. Every Paper is a pane of surface glass, tinted and not blurred; menus and toasts are raised
 * glass, dialogs overlay glass over an unblurred backdrop (`glass.module.css`).
 */
export const theme = createTheme({
  primaryColor: 'brand',
  black: NEUTRALS.light.text,
  colors: {
    gray: RAMPS.gray,
    dark: RAMPS.dark,
    brand: RAMPS.brand,
    accent: RAMPS.accent,
    positive: RAMPS.positive,
    negative: RAMPS.negative,
    warning: RAMPS.warning,
    // Mantine's own error styling and any stray `red`, `green`, `yellow` or `blue` land on the design's own.
    red: RAMPS.negative,
    green: RAMPS.positive,
    yellow: RAMPS.warning,
    blue: RAMPS.accent,
  },
  variantColorResolver,
  respectReducedMotion: true,
  cursorType: 'pointer',
  // Controls are pills: a radius of 28 rounds every button, field and badge up to 56px tall completely. Every step grows
  // by the corner scale, which corners.css raises where the browser draws the continuous corner.
  defaultRadius: 'xl',
  radius: { xs: corner(RADIUS.xs), sm: corner(RADIUS.sm), md: corner(RADIUS.md), lg: corner(RADIUS.lg), xl: corner(RADIUS.xl) },
  shadows: { xs: 'var(--pdf-shadow-xs)', sm: 'var(--pdf-shadow-sm)', md: 'var(--pdf-shadow-md)', lg: 'var(--pdf-shadow-lg)', xl: 'var(--pdf-shadow-xl)' },
  fontFamily: FONT_STACK,
  fontFamilyMonospace: TYPE.mono,
  fontSizes: {
    xs: rem(TYPE.sizes.xs),
    sm: rem(TYPE.sizes.sm),
    md: rem(TYPE.sizes.md),
    lg: rem(TYPE.sizes.lg),
    xl: rem(TYPE.sizes.xl),
  },
  lineHeights: {
    xs: `${TYPE.lineHeights.xs}`,
    sm: `${TYPE.lineHeights.sm}`,
    md: `${TYPE.lineHeights.md}`,
    lg: `${TYPE.lineHeights.lg}`,
    xl: `${TYPE.lineHeights.xl}`,
  },
  fontWeights: { regular: `${TYPE.weights.regular}`, medium: `${TYPE.weights.medium}`, bold: `${TYPE.weights.semibold}` },
  headings: {
    fontFamily: FONT_STACK,
    fontWeight: `${TYPE.weights.semibold}`,
    textWrap: 'balance',
    sizes: {
      h1: { fontSize: rem(TYPE.headings.h1.size), lineHeight: `${TYPE.headings.h1.lineHeight}` },
      h2: { fontSize: rem(TYPE.headings.h2.size), lineHeight: `${TYPE.headings.h2.lineHeight}` },
      h3: { fontSize: rem(TYPE.headings.h3.size), lineHeight: `${TYPE.headings.h3.lineHeight}` },
      h4: { fontSize: rem(TYPE.headings.h4.size), lineHeight: `${TYPE.headings.h4.lineHeight}` },
    },
  },
  components: {
    Paper: extend<PaperFactory>({ defaultProps: { radius: 'lg' }, classNames: { root: glass.surface } }),
    // What is behind a dialog is dimmed and never blurred, which a phone would pay for on every frame.
    Modal: extend<ModalFactory>({
      defaultProps: {
        radius: 'lg',
        centered: true,
        overlayProps: { color: '#000', backgroundOpacity: BACKDROP_OPACITY, blur: 0 },
        closeButtonProps: { 'aria-label': 'Close' },
      },
      classNames: { content: `${glass.overlay} ${classes.dialog}`, header: classes.dialogHead, body: classes.dialogBody, title: classes.dialogTitle },
    }),
    // A menu opens with the focus on its first item. Mantine would give it to an empty box of its own, which has no place in
    // a menu and nothing to read out.
    Menu: extend<MenuFactory>({
      defaultProps: { radius: 'md', withInitialFocusPlaceholder: false },
      classNames: { dropdown: glass.raised, divider: classes.menuDivider, item: classes.menuItem },
    }),
    Alert: extend<AlertFactory>({ defaultProps: { radius: 'md' }, classNames: { root: classes.alert, message: classes.alertMessage } }),
    Button: extend<ButtonFactory>({ defaultProps: { size: 'sm' }, classNames: { root: classes.button } }),
    // The controls of the bars and panels are quiet until they are on or pointed at.
    ActionIcon: extend<ActionIconFactory>({ defaultProps: { variant: 'subtle', color: 'gray', size: 'lg' }, classNames: { root: classes.actionIcon } }),
    Input: extend<InputFactory>({ classNames: { wrapper: classes.inputWrapper, input: classes.input } }),
    // A hint stands under its field, where the eye is when it is needed. It also says which fields may be left blank, so no
    // star marks the rest.
    InputWrapper: extend<InputWrapperFactory>({
      defaultProps: { inputWrapperOrder: ['label', 'input', 'description', 'error'], withAsterisk: false },
      classNames: { root: classes.field, label: classes.fieldLabel, description: classes.fieldHint, error: classes.fieldProblem },
    }),
    NumberInput: extend<NumberInputFactory>({ defaultProps: { hideControls: true, allowDecimal: false } }),
    // Mantine keeps the eye out of the keyboard's way.
    PasswordInput: extend<PasswordInputFactory>({
      defaultProps: { visibilityToggleFocusable: true, visibilityToggleButtonProps: { 'aria-label': 'Show what was typed', c: 'var(--pdf-text-2)' } },
    }),
    // Mantine draws a white tick, which the amber would swallow.
    Checkbox: extend<CheckboxFactory>({
      defaultProps: { radius: 'xs', size: 'xs', iconColor: 'var(--pdf-brand-on-fill)' },
      classNames: { input: classes.checkbox, icon: classes.checkboxIcon },
    }),
    Slider: extend<SliderFactory>({ defaultProps: { size: 'sm' }, classNames: { track: classes.sliderTrack, thumb: classes.sliderThumb } }),
    Notification: extend<NotificationFactory>({
      defaultProps: { radius: 'lg' },
      classNames: { root: glass.raised, icon: classes.notificationIcon, description: classes.notificationText },
    }),
    // Where the toasts stand: under the top bar.
    Notifications: extend<NotificationsFactory>({ classNames: { root: classes.notifications } }),
    // Every Loader and every button's loading state draws Mantine's dots; they stand still under reduced motion.
    Loader: extend<LoaderFactory>({ defaultProps: { type: 'dots' }, classNames: { root: classes.loader } }),
    // One choice of a few: the chosen one is raised out of the track.
    SegmentedControl: extend<SegmentedControlFactory>({
      defaultProps: { withItemsBorders: false },
      classNames: { root: classes.segmented, indicator: classes.segmentedIndicator, label: classes.segmentedLabel },
    }),
    // A row of segments: the variant has no styles of Mantine's. What a hidden tab holds is not kept.
    Tabs: extend<TabsFactory>({ defaultProps: { variant: 'segments', keepMounted: false }, classNames: { list: classes.tabList, tab: classes.tab } }),
  },
});
