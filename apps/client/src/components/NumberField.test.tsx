////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { renderApp } from '../test/harness';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import NumberField from './NumberField';
////////////////////////////////////////////////////////////////////////////////////////??

const given: number[] = [];

const Size = ({ start }: { start: number }) => {
  const [size, setSize] = useState(start);
  return (
    <NumberField
      label="Size"
      min={4}
      max={400}
      value={size}
      onNumber={value => {
        given.push(value);
        setSize(value);
      }}
    />
  );
};

const field = () => screen.getByLabelText('Size');

describe('a number between two others', () => {
  beforeEach(() => {
    given.length = 0;
    renderApp(<Size start={16} />);
  });

  it('can be typed from its first digit, which may be too small by itself', async () => {
    await userEvent.clear(field());
    await userEvent.type(field(), '24');
    expect(field()).toHaveValue('24');
    expect(given).toEqual([24]);
  });

  it('is the nearest one that is allowed once somebody leaves it too small or too large', async () => {
    await userEvent.clear(field());
    await userEvent.type(field(), '2');
    await userEvent.tab();
    expect(field()).toHaveValue('4');
    await userEvent.clear(field());
    await userEvent.type(field(), '900');
    await userEvent.tab();
    expect(field()).toHaveValue('400');
    expect(given).toEqual([4, 9, 90, 400]);
  });

  it('is the last one again when it is left with nothing in it', async () => {
    await userEvent.clear(field());
    expect(field()).toHaveValue('');
    await userEvent.tab();
    expect(field()).toHaveValue('16');
    expect(given).toEqual([]);
  });
});
