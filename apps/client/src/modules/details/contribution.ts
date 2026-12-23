////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../document';
import { editor, type Contribution } from '../workspace';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { writeDetails } from './infrastructure/writeDetails';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import DetailsSection from './presentation/DetailsSection';
////////////////////////////////////////////////////////////////////////////////////////??

export const details: Contribution = {
  name: 'details',
  sections: [{ panel: 'document', name: 'details', order: 40, Component: DetailsSection }],
  commands: [
    {
      id: 'show-details',
      label: 'Show the details of the document',
      words: 'metadata properties title author subject keywords xmp exif attachments hidden remove private',
      order: 44,
      enabled: () => openDocument.get().pages.length > 0,
      run: () => editor.get().openPanel('document'),
    },
  ],
  // When everything else has been written, and before the file says who wrote it.
  exportSteps: [{ name: 'details', at: 'finalize', order: 90, run: writeDetails }],
};
