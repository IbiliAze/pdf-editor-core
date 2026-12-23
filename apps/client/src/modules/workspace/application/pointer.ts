////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { PointerEvent as ReactPointerEvent } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Page } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from './editorStore';
import { commitSession } from './elements';
import { toolById } from './registry';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { ToolCtx } from './contracts';
////////////////////////////////////////////////////////////////////////////////////////??

type PageEvent = ReactPointerEvent<HTMLElement>;

const ctxFor = (event: PageEvent, page: Page, canvas: HTMLCanvasElement | null): ToolCtx => {
  const { left, top } = event.currentTarget.getBoundingClientRect();
  const { zoom } = editor.get();
  return { page, point: { x: (event.clientX - left) / zoom, y: (event.clientY - top) / zoom }, event, canvas };
};

const behaviour = () => toolById(editor.get().tool)?.behaviour;

export const pagePointerDown = (event: PageEvent, page: Page, canvas: HTMLCanvasElement | null): void => {
  editor.set({ activePageId: page.id, introduced: null });
  // A press beside what is being typed ends the typing, and does no more than that.
  if (editor.get().session) commitSession();
  else behaviour()?.pointerDown?.(ctxFor(event, page, canvas));
};

export const pagePointerMove = (event: PageEvent, page: Page, canvas: HTMLCanvasElement | null): void =>
  behaviour()?.pointerMove?.(ctxFor(event, page, canvas));

export const pagePointerUp = (event: PageEvent, page: Page, canvas: HTMLCanvasElement | null): void => behaviour()?.pointerUp?.(ctxFor(event, page, canvas));
