////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IconSearch } from '@eightmile/icons/dynamic';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../document';
import { editor, type Contribution } from '../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { askForKinds, findBy, forgetLeftOut } from './application/kindsStore';
import { askForWords } from './application/searchStore';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import MatchLayer from './presentation/MatchLayer';
import SearchPanel from './presentation/SearchPanel';
////////////////////////////////////////////////////////////////////////////////////////??

export const search: Contribution = {
  name: 'search',
  panels: [{ id: 'search', label: 'Find', icon: IconSearch, order: 20, Component: SearchPanel }],
  pageLayers: [{ name: 'matches', order: 20, Component: MatchLayer }],
  commands: [
    {
      id: 'find',
      label: 'Find text',
      words: 'search words',
      order: 15,
      keys: ['mod+f'],
      whileTyping: true,
      enabled: () => openDocument.get().pages.length > 0,
      run: () => {
        findBy('words');
        editor.get().openPanel('search');
        askForWords();
      },
    },
    {
      id: 'redact-kinds',
      label: 'Redact by kind',
      words: 'remove find email address phone card number national insurance iban personal private',
      order: 16,
      enabled: () => openDocument.get().pages.length > 0,
      run: () => {
        editor.get().openPanel('search');
        askForKinds();
      },
    },
  ],
  onDocumentClosed: forgetLeftOut,
};
