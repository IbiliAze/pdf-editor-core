////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../document';
import type { Contribution } from '../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { closeComparison, openComparison } from './application/compare';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import CompareSection from './presentation/CompareSection';
import ComparisonHost from './presentation/ComparisonHost';
////////////////////////////////////////////////////////////////////////////////////////??

export const compare: Contribution = {
  name: 'compare',
  commands: [
    {
      id: 'compare',
      label: 'Compare with another PDF…',
      words: 'difference changes versions diff side by side redline',
      order: 18,
      task: 'compare',
      enabled: () => openDocument.get().pages.length > 0,
      run: openComparison,
    },
  ],
  sections: [{ panel: 'document', name: 'compare', order: 50, Component: CompareSection }],
  hosts: [{ name: 'comparison', Component: ComparisonHost }],
  onDocumentClosed: closeComparison,
};
