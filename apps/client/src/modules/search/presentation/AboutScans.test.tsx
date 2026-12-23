////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
import { wordsOn } from '../../../test/words';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type PageText } from '../../document';
import { useRecognition } from '../../recognition/application/recognise';
import { editor } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import SearchPanel from './SearchPanel';
////////////////////////////////////////////////////////////////////////////////////////??

const NONE: PageText = { lines: [], blocks: [] };
const recognised = (id: string): PageText => {
  const text = wordsOn(id, [['The heron', 40, 250]]);
  return { ...text, lines: text.lines.map(line => ({ ...line, recognised: true })) };
};

beforeEach(() => {
  const pages = blankPages(4).map((page, pageIndex) => ({ ...page, source: { kind: 'pdf' as const, docId: 'd', pageIndex } }));
  editorWith([], [...pages, ...blankPages(1).map(page => ({ ...page, id: 'added' }))]);
  openDocument.set({ pageText: { p1: wordsOn('p1', [['The heron', 40, 250]]), p2: NONE, p3: recognised('p3'), p4: recognised('p4'), added: NONE } });
  editor.get().openPanel('search');
});

describe('what Find says of scans', () => {
  it('is which pages it did not search, and which it may have missed words on, once there is something to find', async () => {
    renderApp(<SearchPanel />);
    expect(screen.queryByText(/not searched\. A scan/)).toBeNull();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find in document' }), 'heron');
    expect(screen.getByText('Page 2 has no text and was not searched. A scan is a picture: look through it yourself.')).toBeInTheDocument();
    expect(
      screen.getByText('The words of pages 3 and 4 were recognised in a picture. What was missed or misread there is not found: look through them yourself.'),
    ).toBeInTheDocument();
  });

  it('leads to recognising them', async () => {
    renderApp(<SearchPanel />);
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find in document' }), 'heron');
    await userEvent.click(screen.getByRole('button', { name: 'Recognise text' }));
    expect(useRecognition.getState().asking).not.toBeNull();
  });
});
