////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Checkbox } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
import { fieldsOn, type DownloadFieldProps } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

/** Asked only where there is a form. */
const FlattenField = ({ options, change }: DownloadFieldProps) => {
  const hasForms = useDocument(s => s.pages.some(page => fieldsOn(page, s).length > 0));
  if (!hasForms) return null;
  return (
    <Checkbox
      label="Flatten form fields so they cannot be changed"
      checked={options.flattenForms ?? false}
      onChange={event => change({ flattenForms: event.currentTarget.checked })}
    />
  );
};

export default FlattenField;
