////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith } from '../../../test/editor';
import { installEngine, openBytes } from '../../../test/engine';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type FormField } from '../../document';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { extractFormFields } from './readFields';
////////////////////////////////////////////////////////////////////////////////////////??

/** A form with one field of each kind, as pdf-lib writes it. */
const form = async (): Promise<Uint8Array> => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  const made = doc.getForm();
  const place = (y: number) => ({ x: 50, y, width: 100, height: 20 });
  const name = made.createTextField('person.name');
  name.setText('Ada');
  name.setMaxLength(12);
  name.addToPage(page, place(250));
  const about = made.createTextField('about');
  about.enableMultiline();
  about.enableReadOnly();
  about.addToPage(page, place(220));
  const agreed = made.createCheckBox('agreed');
  agreed.addToPage(page, place(190));
  agreed.check();
  const size = made.createRadioGroup('size');
  size.addOptionToPage('small', page, { x: 50, y: 160, width: 12, height: 12 });
  size.addOptionToPage('large', page, { x: 80, y: 160, width: 12, height: 12 });
  size.select('large');
  const country = made.createDropdown('country');
  country.addOptions(['Peru', 'Japan']);
  country.select('Japan');
  country.addToPage(page, place(130));
  const days = made.createOptionList('days');
  days.addOptions(['Mon', 'Tue']);
  days.select('Tue');
  days.addToPage(page, place(100));
  made.createButton('send').addToPage('Send', page, place(70));
  return doc.save();
};

const read = async (annotations: object[]): Promise<FormField[]> =>
  extractFormFields(
    { getAnnotations: async () => annotations } as never,
    { convertToViewportRectangle: ([x1, y1, x2, y2]: number[]) => [x1, 300 - y1, x2, 300 - y2] } as never,
    'p1',
  );
const widget = (over: object) => ({ id: 'w', subtype: 'Widget', fieldType: 'Tx', fieldName: 'f', rect: [10, 10, 60, 30], ...over });

describe('the fields of a form', () => {
  it('are found where they are, with what is in them', async () => {
    installEngine();
    editorWith();
    await openBytes(await form());
    const [{ id }] = openDocument.get().pages;
    const fields = openDocument.get().formFields[id];
    const found = (name: string) => fields.filter(field => field.name === name);
    expect(found('person.name')).toMatchObject([
      { type: 'text', defaultValue: 'Ada', maxLen: 12, multiline: false, readOnly: false, rect: { x: 49.5, y: 29.5 } },
    ]);
    expect(found('about')).toMatchObject([{ multiline: true, readOnly: true, defaultValue: '' }]);
    expect(found('about')[0].maxLen).toBeUndefined();
    expect(found('agreed')).toMatchObject([{ type: 'checkbox', defaultValue: true }]);
    expect(found('size').map(({ type, defaultValue }) => [type, defaultValue])).toEqual([
      ['radio', false],
      ['radio', true],
    ]);
    expect(found('country')).toMatchObject([
      {
        type: 'combo',
        defaultValue: 'Japan',
        options: [
          { value: 'Peru', label: 'Peru' },
          { value: 'Japan', label: 'Japan' },
        ],
      },
    ]);
    expect(found('days')).toMatchObject([{ type: 'list', defaultValue: ['Tue'] }]);
    expect(found('send')).toEqual([]);
  });

  it('are only those that somebody could fill in', async () => {
    const none = [
      { subtype: 'Link' },
      { hidden: true },
      { fieldName: undefined },
      { fieldType: 'Sig' },
      { fieldType: 'Btn', pushButton: true },
      { rect: [10, 10, 10, 10] },
    ];
    expect(await read(none.map(widget))).toEqual([]);
  });

  it('take what the form falls back on, and no limit for a limit of nothing', async () => {
    const [text, list, one, box] = await read([
      widget({ defaultFieldValue: 'as before', maxLen: 0 }),
      widget({ fieldType: 'Ch', fieldValue: null }),
      widget({ fieldType: 'Ch', fieldValue: 'Mon' }),
      widget({ fieldType: 'Btn', checkBox: true, fieldValue: 'Yes' }),
    ]);
    expect(text).toMatchObject({ defaultValue: 'as before', maxLen: undefined });
    expect([list.defaultValue, one.defaultValue]).toEqual([[], ['Mon']]);
    expect(box).toMatchObject({ exportValue: 'Yes', defaultValue: true });
  });

  it('are none when they cannot be read', async () => {
    expect(await extractFormFields({ getAnnotations: () => Promise.reject(new Error('damaged')) } as never, {} as never, 'p1')).toEqual([]);
  });
});
