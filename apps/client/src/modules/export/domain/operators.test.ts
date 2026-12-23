//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { eachOperator } from './operators';
////////////////////////////////////////////////////////////////////////////////////////??

const seen = (content: string): [string, ...unknown[]][] => {
  const all: [string, ...unknown[]][] = [];
  eachOperator(
    Uint8Array.from(content, c => c.charCodeAt(0)),
    (operator, operands) => all.push([operator, ...operands]),
  );
  return all;
};

describe('what a page draws', () => {
  it('is told operator by operator, with the numbers and the names before each', () => {
    expect(seen('q 1 0 0 -1.5 .5 +20 cm/Im1 Do Q')).toEqual([['q'], ['cm', 1, 0, 0, -1.5, 0.5, 20], ['Do', 'Im1'], ['Q']]);
  });

  it('does not take what is inside a text, a comment or a list for an operator', () => {
    expect(seen('(a \\) /X Do (in) it) Tj <2f58> Tj [(b) -20 (c)] TJ % /Y Do\n<</A/B>> BDC\r/Z Do').map(([operator, first]) => [operator, first])).toEqual([
      ['Tj', null],
      ['Tj', null],
      ['TJ', null],
      ['BDC', 'A'],
      ['Do', 'Z'],
    ]);
  });

  it('goes past a picture that stands among the operators, whatever its bytes are', () => {
    expect(seen('BI /W 2 /H 2 ID \x01EI(\x02 /No Do\xff\nEI Q /After Do').map(([operator]) => operator)).toEqual(['BI', 'ID', 'Q', 'Do']);
    expect(seen('ID no end').length).toBe(1);
  });

  it('goes past what is no operator, however long it is', () => {
    const long = 'x'.repeat(200_000);
    expect(seen(`${long} /${long} Do Q`)).toEqual([[long], ['Do', long], ['Q']]);
  });

  it('keeps the last six of what stands before an operator, and comes to the end of what is cut off', () => {
    expect(seen('0 1 2 3 4 5 6 cm')).toEqual([['cm', 1, 2, 3, 4, 5, 6]]);
    expect(seen('/X Do (never closed \\')).toEqual([['Do', 'X']]);
    expect(seen('/X Do <41')).toEqual([['Do', 'X']]);
  });
});
