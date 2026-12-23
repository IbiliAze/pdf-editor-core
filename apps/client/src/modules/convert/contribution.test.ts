////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../test/editor';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../document';
import { useDownloads } from '../export';
import { startTask } from '../workspace/application/tasks';
////////////////////////////////////////////////////////////////////////////////////////??

it('asks how, with pictures chosen, whoever came to make pictures of a PDF, once there is one', () => {
  editorWith([], []);
  useDownloads.setState({ dialogOpen: false });
  startTask('convert');
  expect(useDownloads.getState().dialogOpen).toBe(false);
  openDocument.set({ pages: blankPages(1) });
  expect(useDownloads.getState()).toMatchObject({ dialogOpen: true, startWith: { exporter: 'jpeg' } });
});
