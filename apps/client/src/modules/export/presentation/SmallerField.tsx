////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { NativeSelect } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { DownloadFieldProps } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Smaller } from '../domain/smaller';
////////////////////////////////////////////////////////////////////////////////////////??

const CHOICES: { value: Smaller; label: string }[] = [
  { value: 'light', label: 'A little: looks the same' },
  { value: 'medium', label: 'Medium: good on a screen' },
  { value: 'strong', label: 'A lot: pictures get coarse' },
];

const SmallerField = ({ options: { smaller }, change }: DownloadFieldProps) => (
  <NativeSelect
    label="Make the file smaller"
    description={smaller && 'A page that was scanned or redacted is a picture too. All other words stay as sharp as they are.'}
    data={[{ value: '', label: 'No' }, ...CHOICES]}
    value={smaller ?? ''}
    onChange={event => change({ smaller: (event.currentTarget.value || undefined) as Smaller | undefined })}
  />
);

export default SmallerField;
