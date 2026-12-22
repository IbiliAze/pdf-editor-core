////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../document';
import { editor, type Contribution } from '../workspace';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import MatchLayer from './presentation/MatchLayer';
import SearchPanel from './presentation/SearchPanel';
////////////////////////////////////////////////////////////////////////////////////////??

export const search: Contribution = {
  name: 'search',
  panels: [{ id: 'search', label: 'Find', title: 'Find text (Cmd/Ctrl+F)', order: 20, Component: SearchPanel }],
  pageLayers: [{ name: 'matches', order: 20, Component: MatchLayer }],
  commands: [
    {
      id: 'find',
      label: 'Find text',
      keys: ['mod+f'],
      whileTyping: true,
      enabled: () => openDocument.get().pages.length > 0,
      run: () => editor.set({ panel: 'search' }),
    },
  ],
};
