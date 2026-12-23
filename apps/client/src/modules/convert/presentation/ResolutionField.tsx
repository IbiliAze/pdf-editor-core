////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { NativeSelect } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { DownloadFieldProps } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { RESOLUTIONS, USUAL_DPI } from '../domain/options';
////////////////////////////////////////////////////////////////////////////////////////??

const ResolutionField = ({ options: { pictureDpi = USUAL_DPI }, change }: DownloadFieldProps) => (
  <NativeSelect
    label="Resolution"
    data={RESOLUTIONS.map(({ dpi, label }) => ({ value: String(dpi), label }))}
    value={pictureDpi}
    onChange={event => change({ pictureDpi: Number(event.currentTarget.value) })}
  />
);

export default ResolutionField;
