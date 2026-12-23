////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, screen } from '@testing-library/react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { editor } from '../../workspace';
import PageView from '../../workspace/presentation/PageView';
////////////////////////////////////////////////////////////////////////////////////////??

const box = element({ id: 3, type: 'redact', pageId: 'p1', x: 20, y: 30, w: 100, h: 14 });
const area = () => screen.getByTitle('This area is removed from the exported file');

const show = (): void => {
  editorWith([box]);
  renderApp(<PageView page={blankPages(1)[0]} index={0} />);
};

describe('an area that is to be removed', () => {
  it('says so, and lies over the same part of the page at any zoom', () => {
    show();
    expect(area()).toHaveStyle({ left: '20px', top: '30px', width: '100px', height: '14px' });
    act(() => editor.set({ zoom: 1.5 }));
    expect(area()).toHaveStyle({ left: '30px', top: '45px', width: '150px', height: '21px' });
  });

  it('is marked once a press selects it', () => {
    show();
    act(() => editor.set({ tool: 'select' }));
    expect(area()).not.toHaveAttribute('data-selected');
    fireEvent.pointerDown(area());
    expect(editor.get().selectedIds).toEqual([3]);
    expect(area()).toHaveAttribute('data-selected', 'true');
  });
});
