////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { StoreApi } from 'zustand';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { CONTEXTS } from '../modules/all';
import { openDocument, useDocument, type EditorElement, type Page, type Point } from '../modules/document';
import { editor, installContexts, useEditor } from '../modules/workspace';
import { useAccountDialog } from '../modules/account/application/accountDialog';
import { useComparison } from '../modules/compare/application/comparison';
import { useDownloads } from '../modules/export/application/download';
import { useFieldTool } from '../modules/forms/application/fieldTool';
import { useHeldField } from '../modules/forms/application/fileFields';
import { useLibrary } from '../modules/library/application/library';
import { useCommenting } from '../modules/markup/application/commenting';
import { useSigning } from '../modules/markup/application/images';
import { useMeasuring } from '../modules/markup/application/measuring';
import { useStamping } from '../modules/markup/application/stamps';
import { useLinkDialog } from '../modules/markup/application/tools';
import { useBookmarksView } from '../modules/outline/application/bookmarks';
import { useReview } from '../modules/review/application/comments';
import { useCropping } from '../modules/pages/application/crop';
import { useSplitting } from '../modules/pages/application/pageActions';
import { useRecognition } from '../modules/recognition/application/recognise';
import { useKinds } from '../modules/search/application/kindsStore';
import { showMatches } from '../modules/search/application/searchStore';
import { pagePointerDown, pagePointerMove, pagePointerUp } from '../modules/workspace/application/pointer';
import { useReplacing } from '../modules/workspace/application/replacing';
////////////////////////////////////////////////////////////////////////////////////////??

const asAtFirst = <T>(store: StoreApi<T>): void => store.setState(store.getInitialState(), true);

/** The whole editor as it is when it starts, with nothing open. */
export const freshEditor = (): void => {
  installContexts(CONTEXTS);
  openDocument.set(useDocument.getInitialState(), true);
  editor.set({ ...useEditor.getInitialState(), zoom: 1 }, true);
  asAtFirst(useAccountDialog);
  asAtFirst(useBookmarksView);
  asAtFirst(useCommenting);
  asAtFirst(useComparison);
  asAtFirst(useCropping);
  asAtFirst(useDownloads);
  asAtFirst(useFieldTool);
  asAtFirst(useHeldField);
  asAtFirst(useLibrary);
  asAtFirst(useLinkDialog);
  asAtFirst(useRecognition);
  asAtFirst(useMeasuring);
  asAtFirst(useReplacing);
  asAtFirst(useReview);
  asAtFirst(useSigning);
  asAtFirst(useSplitting);
  asAtFirst(useStamping);
  asAtFirst(useKinds);
  showMatches([], '');
};

/** Pages with nothing on them and no file behind them, called `p1`, `p2` and so on. */
export const blankPages = (count: number, size: { width: number; height: number } = { width: 400, height: 300 }): Page[] =>
  Array.from({ length: count }, (_, i) => ({ id: `p${i + 1}`, source: { kind: 'blank' }, intrinsicRotation: 0, rotation: 0, ...size }));

/** The editor with such pages open, and these elements on them. */
export const editorWith = (elements: EditorElement[] = [], pages = blankPages(1)): void => {
  freshEditor();
  openDocument.set({ pages, elements });
};

/** A pointer event at a place on a page that stands in the corner of the window. */
export const at = ({ x, y }: Point, more: { shiftKey?: boolean; metaKey?: boolean } = {}) => ({
  currentTarget: { getBoundingClientRect: () => ({ left: 0, top: 0 }) },
  clientX: x,
  clientY: y,
  shiftKey: false,
  metaKey: false,
  ctrlKey: false,
  preventDefault: vi.fn(),
  stopPropagation: vi.fn(),
  ...more,
});

/** Uses the tool in hand on a page: pressed at the first place, moved over the others, and let go. */
export const dragOver = (page: Page, [from, ...over]: Point[], more?: Parameters<typeof at>[1]): void => {
  pagePointerDown(at(from, more) as never, page, null);
  for (const point of over) pagePointerMove(at(point, more) as never, page, null);
  pagePointerUp(at(over.at(-1) ?? from, more) as never, page, null);
};

export const elements = (): EditorElement[] => openDocument.get().elements;
