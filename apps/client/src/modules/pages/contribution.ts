////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Contribution } from '../workspace';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import PagesPanel from './presentation/PagesPanel';
import { clearThumbnailCache } from './presentation/Thumbnail';
////////////////////////////////////////////////////////////////////////////////////////??

export const pages: Contribution = {
  name: 'pages',
  panels: [{ id: 'pages', label: 'Pages', title: 'Page thumbnails', order: 10, task: 'merge', Component: PagesPanel }],
  onDocumentClosed: clearThumbnailCache,
};
