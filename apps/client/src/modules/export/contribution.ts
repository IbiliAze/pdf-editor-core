////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { SITE_ORIGIN } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../document';
import type { Contribution } from '../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { askHow } from './application/download';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { buildPdf } from './infrastructure/buildPdf';
import { encryptBytes } from './infrastructure/encrypt';
import { makeSmaller, withRoomFor } from './infrastructure/smaller/makeSmaller';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import DownloadDoneCard from './presentation/DownloadDoneCard';
import DownloadProgress from './presentation/DownloadProgress';
import ExportDialog from './presentation/ExportDialog';
import PasswordField, { isPasswordReady } from './presentation/PasswordField';
import SmallerField from './presentation/SmallerField';
////////////////////////////////////////////////////////////////////////////////////////??

const hasPages = (): boolean => openDocument.get().pages.length > 0;

export const exporting: Contribution = {
  name: 'export',
  exporters: [
    {
      id: 'pdf',
      label: 'PDF',
      extension: 'pdf',
      mime: 'application/pdf',
      order: 10,
      whole: true,
      write: async (state, options) => ({ bytes: await buildPdf(state, withRoomFor(options)) }),
    },
  ],
  exportSteps: [
    {
      // Every file made here says where it came from. The title, the author and the rest are the document's own.
      name: 'producer',
      at: 'finalize',
      order: 100,
      run: async ({ out }) => {
        out.setProducer(`Eight Mile PDF · ${SITE_ORIGIN}`);
        out.setCreator('Eight Mile PDF');
      },
    },
    // When all that is in the file is there, and before it is locked: nobody can look into it after that.
    { name: 'smaller', at: 'postSave', order: 80, run: makeSmaller },
    { name: 'password', at: 'postSave', order: 100, run: encryptBytes },
  ],
  commands: [
    {
      id: 'download',
      label: 'Download',
      words: 'save export pdf',
      order: 10,
      keys: ['mod+s'],
      whileTyping: true,
      // Its keys are heard without a document too, or the browser would save the editor's own page.
      listed: hasPages,
      run: () => askHow(),
    },
    {
      id: 'make-smaller',
      label: 'Make the file smaller…',
      words: 'compress reduce size shrink email',
      task: 'compress',
      enabled: hasPages,
      run: () => askHow({ options: { smaller: 'medium' } }),
    },
  ],
  downloadFields: [
    { name: 'smaller', order: 80, exporters: ['pdf'], Component: SmallerField },
    { name: 'password', order: 90, exporters: ['pdf'], Component: PasswordField, ready: isPasswordReady },
  ],
  hosts: [
    { name: 'export-dialog', Component: ExportDialog },
    { name: 'download-progress', Component: DownloadProgress },
    { name: 'download-done', Component: DownloadDoneCard },
  ],
};
