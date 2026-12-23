////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type FormField, type FormValue, type Page } from '../../document';
import { editor } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import FormFieldsSection from './FormFieldsSection';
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
  editor.set({ zoom: 1, showFields: true });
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
    expect(screen.getByRole('checkbox', { name: 'applicant.news' })).toBeChecked();
  });

  it('draws nothing when form fields are switched off', () => {
    mount([field()]);
    cleanup();
    editor.set({ showFields: false });
    const { container } = render(layer);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('the switch for the fields', () => {
  it('takes them off the page and puts them back', async () => {
    mount([field()]);
    renderApp(<FormFieldsSection />);
    const box = screen.getByRole('checkbox', { name: 'Show form fields' });
    expect(box).toBeChecked();
    await userEvent.click(box);
    expect(screen.queryByTitle('applicant.name')).toBeNull();
    await userEvent.click(box);
    expect(screen.getByTitle('applicant.name')).toBeInTheDocument();
  });
});

describe('filling a form in', () => {
  const values = () => openDocument.get().formValues;
  const CHOICES = [
    { value: 'ie', label: 'Ireland' },
    { value: 'uk', label: '' },
  ];

  it('keeps what is typed in a line and in a larger field', async () => {
    mount([field(), field({ id: 'f2', name: 'notes', multiline: true })]);
    await userEvent.type(screen.getByTitle('applicant.name'), 'Sam');
    await userEvent.type(screen.getByTitle('notes'), 'One{Enter}two');
    expect(values()).toEqual({ 'applicant.name': 'Sam', notes: 'One\ntwo' });
  });

  it('ticks a box and takes the tick away', async () => {
    mount([field({ name: 'news', type: 'checkbox', exportValue: 'Yes' })]);
    const box = screen.getByRole('checkbox', { name: 'news' });
    await userEvent.click(box);
    expect(box).toBeChecked();
    expect(values()).toEqual({ news: true });
    await userEvent.click(box);
    expect(box).not.toBeChecked();
    expect(values()).toEqual({ news: false });
  });

  it('chooses one of a group, and none when it is pressed again', async () => {
    mount(['Small', 'Large'].map((exportValue, i) => field({ id: `r${i}`, name: 'size', type: 'radio', exportValue })));
    // By their names, because a screen reader has nothing else to tell them apart by.
    const [small, large] = ['size: Small', 'size: Large'].map(name => screen.getByRole('radio', { name }));
    await userEvent.click(small);
    await userEvent.click(large);
    expect(values()).toEqual({ size: 'Large' });
    expect(small).not.toBeChecked();
    expect(large).toBeChecked();
    await userEvent.click(large);
    expect(values()).toEqual({ size: '' });
  });

  it('takes "Yes" for a radio button that has no value of its own', async () => {
    mount([field({ name: 'agreed', type: 'radio' })]);
    await userEvent.click(screen.getByRole('radio', { name: 'agreed' }));
    expect(values()).toEqual({ agreed: 'Yes' });
  });

  it('chooses from a dropdown and from a list, which holds more than one', async () => {
    mount([field({ name: 'country', type: 'combo', options: CHOICES }), field({ id: 'f2', name: 'places', type: 'list', options: CHOICES })]);
    await userEvent.selectOptions(screen.getByTitle('country'), 'Ireland');
    await userEvent.selectOptions(screen.getByTitle('places'), 'uk');
    expect(values()).toEqual({ country: 'ie', places: ['uk'] });
    expect(screen.getByTitle('places')).toHaveValue('uk');
  });

  it('shows a list with nothing chosen again when the choice is undone', async () => {
    mount([field({ name: 'places', type: 'list', defaultValue: [], options: CHOICES })]);
    await userEvent.selectOptions(screen.getByTitle('places'), 'uk');
    expect(screen.getByTitle('places')).toHaveValue('uk');
    act(() => void openDocument.get().undo());
    expect(values()).toEqual({});
    expect(screen.getByTitle('places')).toHaveValue('');
  });

  it('leaves the page alone: a press in a field draws nothing on it', () => {
    const drawn = vi.fn();
    openDocument.set({
      formFields: { p1: [field(), field({ id: 'b', name: 'news', type: 'checkbox' })] },
      formValues: {},
      pageText: { p1: { lines: [], blocks: [] } },
    });
    editor.set({ showFields: true });
    render(<div onPointerDown={drawn}>{layer}</div>);
    for (const name of ['applicant.name', 'news']) fireEvent.pointerDown(screen.getByTitle(name));
    expect(drawn).not.toHaveBeenCalled();
  });

  it('does not let a field be changed that the form has locked', async () => {
    mount([field({ name: 'news', type: 'checkbox', readOnly: true }), field({ id: 'f2', name: 'country', type: 'combo', readOnly: true, options: CHOICES })]);
    await userEvent.click(screen.getByRole('checkbox'));
    expect(screen.getByTitle('country')).toBeDisabled();
    expect(values()).toEqual({});
  });
});

describe('what a screen reader says for a field of the file', () => {
  const RAW = 'topmostSubform[0].Page1[0].f1_01[0]';

  it('is what the form says it is for, and its name when the form says nothing', () => {
    mount([field({ name: RAW, label: 'Your first name' }), field({ id: 'f2', name: 'town' })]);
    expect(screen.getByRole('textbox', { name: 'Your first name' })).toHaveAttribute('title', 'Your first name');
    expect(screen.queryByRole('textbox', { name: RAW })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'town' })).toBeInTheDocument();
  });

  it('is what each button of a group stands for, unless each has words of its own', () => {
    const button = (id: string, name: string, exportValue: string, label?: string) => field({ id, name, type: 'radio', exportValue, label });
    mount([
      button('a', 'pay', '1', 'How you pay'),
      button('b', 'pay', '2', 'How you pay'),
      button('c', 'size', '1', 'Small'),
      button('d', 'size', '2', 'Large'),
    ]);
    expect(screen.getAllByRole('radio').map(one => one.getAttribute('aria-label'))).toEqual(['How you pay: 1', 'How you pay: 2', 'Small', 'Large']);
  });

  it('is that it has to be filled in', () => {
    mount([
      field({ required: true }),
      field({ id: 'f2', name: 'news', type: 'checkbox', required: true }),
      field({ id: 'f3', name: 'c', type: 'combo', required: true }),
    ]);
    for (const name of ['applicant.name', 'news', 'c']) expect(screen.getByLabelText(name)).toBeRequired();
  });
});

describe('a field that lies on its side', () => {
  it('is laid out upright and turned about its middle', () => {
    mount([field({ rect: { x: 100, y: 50, w: 20, h: 180 }, angle: 90 })]);
    // 180 wide and 20 high, around the point (110, 140).
    expect(screen.getByRole('textbox')).toHaveStyle({ left: '20px', top: '130px', width: '180px', height: '20px', transform: 'rotate(90deg)' });
  });
});
