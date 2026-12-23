////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { BatesNumbers, DocDecorations } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { batesAt, batesRun, sharesPlaceWith } from './bates';
import { newBand, newBates, newPageNumbers } from './defaults';
////////////////////////////////////////////////////////////////////////////////////////??

const bates = (over: Partial<BatesNumbers> = {}): BatesNumbers => ({ ...newBates(), prefix: 'EX', ...over });
const all = (numbers: BatesNumbers, total: number) => Array.from({ length: total }, (_, index) => batesAt(numbers, index, total));

describe('a Bates number', () => {
  it('has its zeros, and what stands before and after it', () => {
    expect(batesAt(bates(), 0, 3)).toBe('EX000001');
    expect(batesAt(bates({ digits: 4, first: 98, suffix: '-A' }), 2, 3)).toBe('EX0100-A');
    expect(batesAt(bates({ digits: 10, prefix: '' }), 0, 1)).toBe('0000000001');
  });

  it('goes on by one over the pages that get one, whatever pages lie between', () => {
    expect(all(bates({ pages: '2, 4-5' }), 6)).toEqual([null, 'EX000001', null, 'EX000002', 'EX000003', null]);
  });

  it('grows by a digit rather than begin again', () => {
    expect(all(bates({ digits: 4, first: 9999 }), 2)).toEqual(['EX9999', 'EX10000']);
  });
});

describe('the numbers that will be written', () => {
  it('are told by the first and the last', () => {
    expect(batesRun(bates(), 12)).toEqual({ first: 'EX000001', last: 'EX000012', pages: 12, outgrown: false });
    expect(batesRun(bates({ pages: '3-', first: 40 }), 12)).toEqual({ first: 'EX000040', last: 'EX000049', pages: 10, outgrown: false });
  });

  it('are none when no page is meant', () => {
    expect(batesRun(bates({ pages: '20' }), 12)).toBeNull();
    expect(batesRun(bates({ pages: 'odd ones' }), 12)).toBeNull();
  });

  it('say when they need more digits than they were given', () => {
    expect(batesRun(bates({ digits: 4, first: 9990 }), 12)).toMatchObject({ last: 'EX10001', outgrown: true });
  });
});

describe('what stands in the same place', () => {
  const shared = (over: Partial<BatesNumbers>, others: DocDecorations, total = 4) => sharesPlaceWith({ ...others, bates: bates(over) }, total);

  it('is the page number, when it has the same corner on one of the same pages', () => {
    const pageNumbers = { ...newPageNumbers(), position: 'br' as const };
    expect(shared({ position: 'br' }, { pageNumbers })).toEqual(['page numbers']);
    expect(shared({ position: 'bl' }, { pageNumbers })).toEqual([]);
    expect(shared({ position: 'tr' }, { pageNumbers })).toEqual([]);
    expect(shared({ position: 'br', pages: '1-2' }, { pageNumbers: { ...pageNumbers, pages: '3-4' } })).toEqual([]);
  });

  it('is a header or a footer, where it has words', () => {
    const others = { header: newBand('{filename}'), footer: { ...newBand(), right: '{n}' } };
    expect(shared({ position: 'tc' }, others)).toEqual(['header']);
    expect(shared({ position: 'tl' }, others)).toEqual([]);
    expect(shared({ position: 'br' }, others)).toEqual(['footer']);
    expect(shared({ position: 'br' }, { ...others, pageNumbers: { ...newPageNumbers(), position: 'br' } })).toEqual(['page numbers', 'footer']);
  });

  it('is nothing when they are not written, or have a line of their own', () => {
    expect(sharesPlaceWith({ pageNumbers: newPageNumbers() }, 4)).toEqual([]);
    expect(shared({ position: 'bc' }, { pageNumbers: { ...newPageNumbers(), template: ' ' } })).toEqual([]);
    expect(shared({ position: 'bc' }, { pageNumbers: { ...newPageNumbers(), margin: 60 } })).toEqual([]);
  });
});
