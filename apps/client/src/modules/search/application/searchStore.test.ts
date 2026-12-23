////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { showMatches, useSearch } from './searchStore';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Match } from '../domain/match';
////////////////////////////////////////////////////////////////////////////////////////??

const BOX = { x: 0, y: 0, w: 1, h: 1 };
const match = (lineId: string, start = 0): Match => ({ pageId: 'p', lineId, start, end: start + 1, rect: BOX, cover: BOX, angle: 0, text: 'a' });
const index = () => useSearch.getState().index;

describe('what was found', () => {
  it('stays at the match that is looked at while more pages are read', () => {
    showMatches([match('b'), match('c'), match('d')], 'a');
    useSearch.setState({ index: 1 });
    showMatches([match('a'), match('b'), match('c'), match('d'), match('e')], 'a');
    expect(index()).toBe(2);
  });

  it('begins at the first when something else is looked for', () => {
    useSearch.setState({ index: 1 });
    showMatches([match('b'), match('c')], 'ab');
    expect(index()).toBe(0);
  });

  it('stays within what there is when the match is gone', () => {
    showMatches([match('a'), match('b'), match('c')], 'x');
    useSearch.setState({ index: 2 });
    showMatches([match('a'), match('b')], 'x');
    expect(index()).toBe(1);
    showMatches([], 'x');
    expect(index()).toBe(0);
    showMatches([match('a')], 'x');
    expect(index()).toBe(0);
  });
});
