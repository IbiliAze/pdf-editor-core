export interface ElementBase {
  id: number;
  pageId: string;
}

/**
 * Open registry of element types. Feature modules add their own via
 * declaration merging:
 *   declare module '../../document/domain/elements' { interface ElementMap { shape: ShapeElement } }
 */
export interface ElementMap {}

export type EditorElement = ElementMap[keyof ElementMap] & ElementBase & { type: string };
