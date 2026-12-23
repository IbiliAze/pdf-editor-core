////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../document';
import type { Contribution } from '../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { library as state } from './application/library';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import LibraryHost from './presentation/LibraryHost';
import RecentButton from './presentation/RecentButton';
import WelcomeRecent from './presentation/WelcomeRecent';
////////////////////////////////////////////////////////////////////////////////////////??

export const library: Contribution = {
  name: 'library',
  hosts: [{ name: 'library', Component: LibraryHost }],
  welcomeItems: [{ name: 'recent-documents', order: 10, Component: WelcomeRecent }],
  footItems: [{ name: 'recent-documents', order: 5, Component: RecentButton }],
  commands: [
    {
      id: 'recent-documents',
      label: 'Recent documents',
      words: 'open kept autosave history browser',
      order: 6,
      // Before a document is open they are on the desk.
      enabled: () => openDocument.get().pages.length > 0,
      run: () => state.set({ dialogOpen: true }),
    },
  ],
};
