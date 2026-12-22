////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Contribution } from '../workspace';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { fillForm } from './infrastructure/fillForm';
import { extractFormFields } from './infrastructure/readFields';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import FormFieldsSection from './presentation/FormFieldsSection';
import FormLayer from './presentation/FormLayer';
////////////////////////////////////////////////////////////////////////////////////////??

export const forms: Contribution = {
  name: 'forms',
  pageReaders: [{ name: 'forms', read: async (pdfPage, viewport, page) => ({ fields: await extractFormFields(pdfPage, viewport, page.id) }) }],
  pageLayers: [{ name: 'forms', order: 10, Component: FormLayer }],
  sections: [{ panel: 'document', name: 'form-fields', order: 10, Component: FormFieldsSection }],
  exportSteps: [{ name: 'form', at: 'beforeDrawing', order: 10, run: fillForm }],
};
