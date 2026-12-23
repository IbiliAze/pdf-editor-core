////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Contribution } from '../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { addRecognised } from './application/addText';
import { askToRecognise, canRecognise } from './application/pages';
import { forgetRun } from './application/recognise';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { writeInvisible } from './infrastructure/writeInvisible';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import ReadingCard from './presentation/ReadingCard';
import RecogniseDialog from './presentation/RecogniseDialog';
import RecognisedSection from './presentation/RecognisedSection';
////////////////////////////////////////////////////////////////////////////////////////??

export const recognition: Contribution = {
  name: 'recognition',
  pageReaders: [{ name: 'recognised', addTo: addRecognised }],
  commands: [
    {
      id: 'recognise-text',
      label: 'Recognise text',
      words: 'ocr scan picture photo read image searchable words',
      order: 17,
      task: 'ocr',
      enabled: canRecognise,
      run: askToRecognise,
    },
  ],
  sections: [{ panel: 'document', name: 'recognised', order: 30, Component: RecognisedSection }],
  // Before the numbers of the pages are drawn, and under everything.
  exportSteps: [{ name: 'recognised', at: 'onPage', order: 5, run: writeInvisible }],
  hosts: [
    { name: 'recognise-dialog', Component: RecogniseDialog },
    { name: 'recognising', over: 'desk', Component: ReadingCard },
  ],
  onDocumentClosed: forgetRun,
};
