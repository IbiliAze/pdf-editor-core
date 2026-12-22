////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { render } from '@testing-library/react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { ImageElement } from '../domain/elements';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { ImageView } from './views';
////////////////////////////////////////////////////////////////////////////////////////??

describe('a picture on a page', () => {
  const shown = (turn?: number): CSSStyleDeclaration => {
    openDocument.set({ assets: { a: { id: 'a', url: 'blob:picture' } as never } });
    const el = element({ id: 1, type: 'image', pageId: 'p1', x: 0, y: 0, w: 60, h: 120, assetId: 'a', turn }) as ImageElement;
    const { container } = render(<ImageView el={el} ctx={{ zoom: 2, selected: false, on: {} } as never} />);
    return container.querySelector('img')!.style;
  };

  it('fills its box, and lies in it on its side when its page was turned', () => {
    expect(shown().transform).toBe('');
    expect(shown(90)).toMatchObject({ width: '240px', height: '120px', transform: 'translate(-50%, -50%) rotate(90deg)' });
    expect(shown(180)).toMatchObject({ width: '120px', height: '240px' });
  });
});
