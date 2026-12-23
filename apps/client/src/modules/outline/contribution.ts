////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../document';
import type { Contribution } from '../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { addBookmark, forgetBookmarks, showBookmarks } from './application/bookmarks';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { writeOutline } from './infrastructure/writeOutline';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import BookmarksNote from './presentation/BookmarksNote';
import BookmarksSection from './presentation/BookmarksSection';
////////////////////////////////////////////////////////////////////////////////////////??

const hasDocument = (): boolean => openDocument.get().pages.length > 0;

export const outline: Contribution = {
  name: 'outline',
  sections: [{ panel: 'pages', name: 'bookmarks', order: 10, Component: BookmarksSection }],
  commands: [
    {
      id: 'add-bookmark',
      label: 'Add a bookmark for this page',
      words: 'outline contents chapter',
      order: 43,
      enabled: hasDocument,
      run: () => void addBookmark(),
    },
    {
      id: 'show-bookmarks',
      label: 'Show the bookmarks',
      words: 'outline contents chapters table edit',
      order: 43,
      enabled: hasDocument,
      run: showBookmarks,
    },
  ],
  downloadFields: [{ name: 'bookmarks', order: 45, exporters: ['pdf'], Component: BookmarksNote }],
  // After the crop, whose corner it leads to, and before the file is closed.
  exportSteps: [{ name: 'outline', at: 'finalize', order: 60, run: writeOutline }],
  onDocumentClosed: forgetBookmarks,
};
