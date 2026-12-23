////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../document';
import { askHow } from '../export';
import type { Contribution } from '../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { writePictures } from './application/writePictures';
import { writeTables } from './application/writeTables';
import { writeMarkdown, writePlainText } from './application/writeWords';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import ResolutionField from './presentation/ResolutionField';
////////////////////////////////////////////////////////////////////////////////////////??

export const convert: Contribution = {
  name: 'convert',
  exporters: [
    {
      id: 'png',
      label: 'Pictures (PNG)',
      extension: 'png',
      mime: 'image/png',
      order: 20,
      hint: 'Sharp, and larger. A picture of each page. Several pages come in one zip file.',
      write: writePictures('image/png', 'png'),
    },
    {
      id: 'jpeg',
      label: 'Pictures (JPEG)',
      extension: 'jpg',
      mime: 'image/jpeg',
      order: 21,
      hint: 'Smaller, with a little less detail: good for scans and photos. Several pages come in one zip file.',
      write: writePictures('image/jpeg', 'jpg'),
    },
    {
      id: 'text',
      label: 'Plain text',
      extension: 'txt',
      mime: 'text/plain;charset=utf-8',
      order: 30,
      readsPages: true,
      hint: 'The words alone, as they read now, with what you changed and added. Notes are left out.',
      write: writePlainText,
    },
    {
      id: 'markdown',
      label: 'Markdown',
      extension: 'md',
      mime: 'text/markdown;charset=utf-8',
      order: 31,
      readsPages: true,
      hint: 'The words with their headings, lists and tables marked. These are found by how the page looks, so read it through.',
      write: writeMarkdown,
    },
    {
      id: 'csv',
      label: 'Tables (CSV)',
      extension: 'csv',
      mime: 'text/csv;charset=utf-8',
      order: 32,
      readsPages: true,
      hint: 'The tables alone, for a spreadsheet. Several come in one zip file. They are found by how the page looks, so check the figures.',
      write: writeTables,
    },
  ],
  commands: [
    {
      id: 'save-as-pictures',
      label: 'Save the pages as pictures…',
      words: 'jpg jpeg png image convert export',
      task: 'convert',
      enabled: () => openDocument.get().pages.length > 0,
      run: () => askHow({ exporter: 'jpeg' }),
    },
  ],
  downloadFields: [{ name: 'resolution', order: 10, exporters: ['png', 'jpeg'], Component: ResolutionField }],
};
