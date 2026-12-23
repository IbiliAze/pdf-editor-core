////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Checkbox } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { editor, useEditor } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

const FormFieldsSection = () => {
  const show = useEditor(s => s.showFields);
  return (
    <Checkbox
      label="Show form fields"
      description="Fillable fields are outlined on the page while this is on."
      checked={show}
      onChange={event => editor.set({ showFields: event.currentTarget.checked })}
    />
  );
};

export default FormFieldsSection;
