////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IconStack } from '@eightmile/icons/dynamic';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../document';
import { pageInView, type Contribution } from '../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { askToCrop, CROP_TOOL, cropTool, isPageInViewCropped, showWhole } from './application/crop';
import { chooseInsertion, insertBlank, rotatePages, useSplitting } from './application/pageActions';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { drawAnswers, laySheets } from './infrastructure/laySheets';
import { tellMissingMarks } from './infrastructure/marks';
import { writeCrop } from './infrastructure/writeCrop';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { IconCrop } from '../../components/icons';
import CropBar from './presentation/CropBar';
import CropDialog from './presentation/CropDialog';
import CropLayer from './presentation/CropLayer';
import PagesPanel from './presentation/PagesPanel';
import SheetsField from './presentation/SheetsField';
import SplitDialog from './presentation/SplitDialog';
import { clearThumbnailCache } from './presentation/Thumbnail';
////////////////////////////////////////////////////////////////////////////////////////??

const hasDocument = (): boolean => openDocument.get().pages.length > 0;

/** Does something to the page that somebody is looking at. */
const toThisPage = (act: (pageId: string) => void) => (): void => {
  const seen = pageInView();
  if (seen) act(seen.page.id);
};

export const pages: Contribution = {
  name: 'pages',
  commands: [
    {
      id: 'blank-page',
      label: 'Add a blank page after this one',
      words: 'insert new empty',
      order: 40,
      enabled: hasDocument,
      run: toThisPage(id => insertBlank(id, 'same')),
    },
    {
      id: 'insert-pdf',
      label: 'Insert another PDF after this page',
      words: 'merge combine join add file',
      order: 40,
      enabled: hasDocument,
      run: toThisPage(chooseInsertion),
    },
    {
      id: 'rotate-right',
      label: 'Rotate this page right',
      words: 'turn clockwise',
      order: 41,
      enabled: hasDocument,
      run: toThisPage(id => rotatePages([id], 90)),
    },
    {
      id: 'rotate-left',
      label: 'Rotate this page left',
      words: 'turn anticlockwise',
      order: 41,
      enabled: hasDocument,
      run: toThisPage(id => rotatePages([id], -90)),
    },
    {
      id: 'crop-page',
      label: 'Crop this page',
      words: 'trim cut margins edges size',
      order: 41,
      enabled: hasDocument,
      run: toThisPage(id => askToCrop([id])),
    },
    {
      id: 'show-whole-page',
      label: 'Show the whole page again',
      words: 'crop uncrop reset margins',
      order: 41,
      enabled: isPageInViewCropped,
      run: toThisPage(id => showWhole([id])),
    },
    {
      id: 'split',
      label: 'Split into separate files',
      words: 'extract pages ranges',
      order: 42,
      enabled: hasDocument,
      run: () => useSplitting.setState({ open: true }),
    },
  ],
  tools: [
    {
      id: CROP_TOOL,
      label: 'Crop',
      icon: IconCrop,
      group: 'page',
      order: 60,
      task: 'crop',
      behaviour: cropTool,
      hint: 'Drag a frame around what should stay. Cropping hides the rest and does not remove it; use Redact for that.',
    },
  ],
  pageLayers: [{ name: 'crop', order: 90, Component: CropLayer }],
  hosts: [
    { name: 'split', Component: SplitDialog },
    { name: 'crop-bar', over: 'desk', Component: CropBar },
    { name: 'crop-dialog', Component: CropDialog },
  ],
  panels: [{ id: 'pages', label: 'Pages', icon: IconStack, order: 10, task: 'merge', Component: PagesPanel }],
  downloadFields: [{ name: 'sheets', order: 60, exporters: ['pdf'], Component: SheetsField, isForOneUse: ({ sheets }) => Boolean(sheets) }],
  exportSteps: [
    { name: 'answers-for-sheets', at: 'beforeDrawing', order: 5, run: drawAnswers },
    { name: 'crop', at: 'finalize', order: 50, run: writeCrop },
    // The comments of the document are as they will be by now.
    { name: 'marks-on-sheets', at: 'finalize', order: 52, run: tellMissingMarks },
    // Before the password is set: a locked file cannot be laid out any more.
    { name: 'sheets', at: 'postSave', order: 50, run: laySheets },
  ],
  onDocumentClosed: clearThumbnailCache,
};
