////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { ExportOptions } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import ResolutionField from './ResolutionField';
////////////////////////////////////////////////////////////////////////////////////////??

const Asked = ({ heard }: { heard: (options: ExportOptions) => void }) => {
  const [options, setOptions] = useState<ExportOptions>({});
  const change = (patch: Partial<ExportOptions>) => {
    setOptions({ ...options, ...patch });
    heard(patch);
  };
  return <ResolutionField options={options} change={change} pageIds={['p1']} />;
};

it('asks how fine the pictures are to be, and is at 150 dots to the inch until somebody says otherwise', () => {
  const heard = vi.fn();
  renderApp(<Asked heard={heard} />);
  const field = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Resolution' });
  expect(field.value).toBe('150');
  fireEvent.change(field, { target: { value: '300' } });
  expect(heard).toHaveBeenCalledWith({ pictureDpi: 300 });
  expect(field.value).toBe('300');
});
