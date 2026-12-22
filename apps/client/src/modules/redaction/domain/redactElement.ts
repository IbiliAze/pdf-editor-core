////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { EditorElement, ElementBase } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * An area whose content is removed, not merely covered. Redacting forces the
 * page to be rasterised at export, which is the only way to guarantee the
 * original text is gone from the file rather than hidden behind a rectangle.
 */
export interface RedactElement extends ElementBase {
  type: 'redact';
  x: number;
  y: number;
  w: number;
  h: number;
}

declare module '../../document/domain/elements' {
  interface ElementMap {
    redact: RedactElement;
  }
}

/** Which of these pages have something on them to be removed. */
export const redactedPageIds = (state: { elements: EditorElement[] }, pageIds: readonly string[]): string[] => [
  ...new Set(state.elements.flatMap(el => (el.type === 'redact' && pageIds.includes(el.pageId) ? [el.pageId] : []))),
];
