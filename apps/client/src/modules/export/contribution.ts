////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { SITE_ORIGIN } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../document';
import type { Contribution } from '../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useDownloads } from './application/download';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { buildPdf } from './infrastructure/buildPdf';
import { encryptBytes } from './infrastructure/encrypt';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import DownloadDoneCard from './presentation/DownloadDoneCard';
import ExportDialog from './presentation/ExportDialog';
////////////////////////////////////////////////////////////////////////////////////////??

export const exporting: Contribution = {
  name: 'export',
  exporters: [{ id: 'pdf', label: 'PDF', extension: 'pdf', mime: 'application/pdf', order: 10, write: buildPdf }],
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
    { name: 'password', at: 'postSave', order: 100, run: encryptBytes },
  ],
  commands: [
    {
      id: 'download',
      label: 'Download',
      keys: ['mod+s'],
      whileTyping: true,
      run: () => {
        if (openDocument.get().pages.length) useDownloads.setState({ dialogOpen: true });
      },
    },
  ],
  hosts: [
    { name: 'export-dialog', Component: ExportDialog },
    { name: 'download-done', Component: DownloadDoneCard },
  ],
};
