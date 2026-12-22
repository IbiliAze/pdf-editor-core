////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, cleanup, render, screen } from '@testing-library/react';
import { createRef } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type FormField, type FormValue, type Page } from '../../document';
import { editor } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useFormView } from '../application/formView';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import FormLayer from './FormLayer';
////////////////////////////////////////////////////////////////////////////////////////??

const page: Page = {
  id: 'p1',
  source: { kind: 'blank' },
  intrinsicRotation: 0,
  rotation: 0,
  width: 600,
  height: 800,
};

const field = (over: Partial<FormField> = {}): FormField => ({
  id: 'f1',
  pageId: 'p1',
  name: 'applicant.name',
  type: 'text',
  rect: { x: 10, y: 20, w: 200, h: 18 },
  defaultValue: '',
  readOnly: false,
  multiline: false,
  ...over,
});

const layer = <FormLayer page={page} index={0} elements={[]} canvasRef={createRef<HTMLCanvasElement>()} />;

const mount = (fields: FormField[], formValues: Record<string, FormValue> = {}) => {
  openDocument.set({ formFields: { p1: fields }, formValues, pageText: { p1: { lines: [], blocks: [] } } });
  editor.set({ zoom: 1 });
  useFormView.setState({ show: true });
  return render(layer);
};

describe('FormLayer', () => {
  it('leaves a field with no length limit unrestricted', () => {
    // pdf.js reports 0 for "no limit"; as an HTML maxlength that would make the
    // field reject every keystroke.
    mount([field({ maxLen: undefined })]);
    expect(screen.getByTitle('applicant.name')).not.toHaveAttribute('maxlength');
  });

  it('shows no fields on a page that was turned until it is read again, because they would be out of place', () => {
    mount([field()]);
    act(() => openDocument.set({ pageText: {} }));
    expect(screen.queryByTitle('applicant.name')).toBeNull();
  });

  it('passes a real length limit through', () => {
    mount([field({ maxLen: 12 })]);
    expect(screen.getByTitle('applicant.name')).toHaveAttribute('maxlength', '12');
  });

  it('shows the value already in the document', () => {
    mount([field({ defaultValue: 'Alex Morgan' })]);
    expect(screen.getByTitle<HTMLInputElement>('applicant.name').value).toBe('Alex Morgan');
  });

  it('prefers what the user typed over the document value', () => {
    mount([field({ defaultValue: 'Alex Morgan' })], { 'applicant.name': 'Sam Patel' });
    expect(screen.getByTitle<HTMLInputElement>('applicant.name').value).toBe('Sam Patel');
  });

  it('renders a multiline field as a textarea', () => {
    mount([field({ multiline: true })]);
    expect(screen.getByTitle('applicant.name').tagName).toBe('TEXTAREA');
  });

  it('marks a read-only field as such', () => {
    mount([field({ readOnly: true })]);
    expect(screen.getByTitle('applicant.name')).toHaveAttribute('readonly');
  });

  it('offers every choice of a dropdown', () => {
    mount([
      field({
        type: 'combo',
        options: [
          { value: 'ie', label: 'Ireland' },
          { value: 'uk', label: 'United Kingdom' },
        ],
      }),
    ]);
    const select = screen.getByTitle<HTMLSelectElement>('applicant.name');
    expect(select.tagName).toBe('SELECT');
    // the blank option plus the two real ones
    expect(select.options).toHaveLength(3);
  });

  it('renders a checkbox as a toggle that reflects its state', () => {
    mount([field({ id: 'f2', name: 'applicant.news', type: 'checkbox', exportValue: 'Yes' })], {
      'applicant.news': true,
    });
    expect(screen.getByTitle('applicant.news').className).toContain('checked');
  });

  it('draws nothing when form fields are switched off', () => {
    mount([field()]);
    cleanup();
    useFormView.setState({ show: false });
    const { container } = render(layer);
    expect(container).toBeEmptyDOMElement();
  });
});
