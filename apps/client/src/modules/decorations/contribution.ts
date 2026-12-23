////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IconFileText } from '@eightmile/icons/dynamic';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Contribution } from '../workspace';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { decorationWords } from './infrastructure/decorationWords';
import { drawDecorations } from './infrastructure/drawDecorations';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import DecorationLayer from './presentation/DecorationLayer';
import DecorationsSection from './presentation/DecorationsSection';
import DocumentPanel from './presentation/DocumentPanel';
////////////////////////////////////////////////////////////////////////////////////////??

export const decorations: Contribution = {
  name: 'decorations',
  panels: [{ id: 'document', label: 'Document', icon: IconFileText, order: 30, Component: DocumentPanel }],
  sections: [{ panel: 'document', name: 'decorations', order: 20, Component: DecorationsSection }],
  pageLayers: [{ name: 'decorations', order: 30, Component: DecorationLayer }],
  pageWords: [{ name: 'decorations', read: decorationWords }],
  // Last of all, so that a page's number is not lost under something added to the page.
  exportSteps: [{ name: 'decorations', at: 'onPage', order: 10, run: ({ pages }, page, index) => drawDecorations(page, index, pages.length) }],
};
