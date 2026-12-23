////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { ExportOptions } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import SheetsField from './SheetsField';
////////////////////////////////////////////////////////////////////////////////////////??

let options: ExportOptions;
const Field = ({ count }: { count: number }) => {
  const [chosen, setChosen] = useState<ExportOptions>({});
  options = chosen;
  return (
    <SheetsField options={chosen} change={patch => setChosen(before => ({ ...before, ...patch }))} pageIds={Array.from({ length: count }, (_, i) => `p${i}`)} />
  );
};
const choose = (label: string, value: string) => fireEvent.change(screen.getByRole('combobox', { name: label }), { target: { value } });
const said = () => screen.getByRole('status').textContent;

describe('pages per sheet', () => {
  it('is one at first, and asks nothing more', () => {
    renderApp(<Field count={5} />);
    expect(options.sheets).toBeUndefined();
    expect(screen.queryByRole('combobox', { name: 'Paper' })).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('says how many sides it makes and what is left out', async () => {
    renderApp(<Field count={5} />);
    choose('Pages per sheet', '4');
    expect(options.sheets).toEqual({ layout: 4, paper: 'A4', frames: false });
    expect(said()).toBe('Makes 2 sides of A4.');
    expect(screen.getByText(/Links, notes, bookmarks and attachments are left out.*form.*cannot be changed/)).toBeInTheDocument();
    choose('Paper', 'Letter');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Thin frames around the pages' }));
    expect(options.sheets).toEqual({ layout: 4, paper: 'Letter', frames: true });
    choose('Pages per sheet', '9');
    expect(options.sheets).toEqual({ layout: 9, paper: 'Letter', frames: true });
    expect(said()).toBe('Makes 1 side of Letter.');
    choose('Pages per sheet', '1');
    expect(options.sheets).toBeUndefined();
  });

  it.each([
    [13, 'Makes 4 sheets of A4, with 3 blank pages at the end.'],
    [3, 'Makes 1 sheet of A4, with 1 blank page at the end.'],
    [8, 'Makes 2 sheets of A4.'],
  ])('says how a booklet of %i pages is printed', (count, words) => {
    renderApp(<Field count={count} />);
    choose('Pages per sheet', 'booklet');
    expect(options.sheets).toEqual({ layout: 'booklet', paper: 'A4', frames: false });
    expect(said()).toBe(`${words} Print on both sides, flipped on the short edge, then fold in the middle.`);
  });
});
