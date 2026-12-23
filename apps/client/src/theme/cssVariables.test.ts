////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { DEFAULT_THEME, mergeMantineTheme } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { cssVariablesResolver } from './cssVariables';
import { theme } from './theme';
import { CANVAS, FOCUS, NEUTRALS, SCHEMES, SEMANTIC, SEMANTIC_ALIASES, SEMANTIC_NAMES } from './tokens';
////////////////////////////////////////////////////////////////////////////////////////??

const resolved: Record<(typeof SCHEMES)[number], Record<string, string>> = cssVariablesResolver(mergeMantineTheme(DEFAULT_THEME, theme));

/** Follows `var(--x)` to the value the scheme gives it, as the browser does. */
const valueOf = (scheme: (typeof SCHEMES)[number], name: string): string | undefined => {
  const value = resolved[scheme][name];
  const inner = /^var\((--[\w-]+)\)$/.exec(value ?? '')?.[1];
  return inner ? valueOf(scheme, inner) : value;
};

describe.each(SCHEMES)('the CSS variables of the %s scheme', scheme => {
  it('paints cards and fields raised, over a ground of their own', () => {
    expect(valueOf(scheme, '--pdf-ground')).toBe(NEUTRALS[scheme].ground);
    expect(valueOf(scheme, '--mantine-color-body')).toBe(NEUTRALS[scheme].raised);
    expect(valueOf(scheme, '--mantine-color-text')).toBe(NEUTRALS[scheme].text);
  });

  it.each(SEMANTIC_NAMES)('points every variable Mantine reads for %s at the tokens', name => {
    const tokens = SEMANTIC[scheme][name];
    expect(valueOf(scheme, `--mantine-color-${name}-filled`)).toBe(tokens.fill);
    expect(valueOf(scheme, `--mantine-color-${name}-light`)).toBe(tokens.wash);
    expect(valueOf(scheme, `--mantine-color-${name}-light-color`)).toBe(tokens.ink);
    expect(valueOf(scheme, `--mantine-color-${name}-text`)).toBe(tokens.ink);
  });

  it('lands Mantine’s own red, green, yellow and blue on the design’s, and its errors on the negative one', () => {
    for (const [alias, name] of Object.entries(SEMANTIC_ALIASES)) expect(valueOf(scheme, `--mantine-color-${alias}-filled`)).toBe(SEMANTIC[scheme][name].fill);
    expect(valueOf(scheme, '--mantine-color-error')).toBe(SEMANTIC[scheme].negative.ink);
  });

  // The amber is 1.9:1 on white, so the ring around what has the focus has a colour of its own.
  it('rings what has the focus in a colour that can be seen', () => {
    expect(resolved[scheme]['--pdf-focus']).toBe(FOCUS[scheme]);
  });

  it('writes each shadow as layers of black', () => {
    expect(valueOf(scheme, '--pdf-shadow-sm')).toMatch(/^0 \d+px \d+px rgb\(0 0 0 \/ [\d.]+\)(, 0 \d+px \d+px rgb\(0 0 0 \/ [\d.]+\))*$/);
  });
});

// A page is somebody's document and stays white in the dark, and what is drawn over it has to be seen on white.
it('gives every mark on a page one value, whatever the scheme', () => {
  const { variables, light, dark } = resolved as unknown as Record<'variables' | 'light' | 'dark', Record<string, string>>;
  const marks = Object.keys(variables).filter(name => name.startsWith('--pdf-mark-'));

  expect(marks).toHaveLength(Object.keys(CANVAS).length);
  expect(variables['--pdf-mark-page']).toBe(CANVAS.page);
  expect(variables['--pdf-mark-match-current-wash']).toBe(CANVAS.matchCurrentWash);
  expect([...Object.keys(light), ...Object.keys(dark)].filter(name => name.startsWith('--pdf-mark-'))).toEqual([]);
});
