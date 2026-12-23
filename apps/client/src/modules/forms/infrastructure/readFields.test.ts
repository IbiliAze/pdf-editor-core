////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDict, PDFDocument, PDFName, PDFString, type PDFCheckBox, type PDFField, type PDFTextField } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith } from '../../../test/editor';
import { installEngine, openBytes } from '../../../test/engine';
import { layered } from '../../../test/layers';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type FormField } from '../../document';
import { buildPdf, exportStateOf } from '../../export';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { learnNames, usedNames } from '../application/fieldNames';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { answerWords } from './answerWords';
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

/** Fields of every kind, on layers that are off and on. Each says by its name how it is made and on which. */
const onLayers = async (): Promise<Uint8Array> => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 700]);
  const made = doc.getForm();
  const { context, catalog } = doc;
  const [off, on] = ['Notes', 'Drawing'].map(name => context.register(context.obj({ Type: 'OCG', Name: PDFString.of(name) })));
  catalog.set(PDFName.of('OCProperties'), context.obj({ OCGs: [off, on], D: { OFF: [off] } }));
  const layers = { off, on, 'off by a rule': context.obj({ Type: 'OCMD', VE: ['Not', on] }), 'on none': undefined };
  const place = (n: number) => ({ x: 20 + (n % 4) * 90, y: 670 - Math.floor(n / 4) * 25, width: 80, height: 20 });
  const kinds: Record<string, (name: string) => PDFField & { addToPage?: unknown }> = {
    text: name => made.createTextField(name),
    'bare text': name => made.createTextField(name),
    password: name => {
      const field = made.createTextField(name);
      field.enablePassword();
      return field;
    },
    'empty box': name => made.createCheckBox(name),
    'ticked box': name => made.createCheckBox(name),
    'bare dropdown': name => made.createDropdown(name),
    'bare list': name => made.createOptionList(name),
    'bare password': name => {
      const field = made.createTextField(name);
      field.enablePassword();
      return field;
    },
    'bare box': name => made.createCheckBox(name),
  };
  let n = 0;
  for (const [kind, make] of Object.entries(kinds))
    for (const [layer, oc] of Object.entries(layers)) {
      const field = make(`${kind}, ${layer}`);
      (field as PDFTextField).addToPage(page, place(n));
      n += 1;
      if (kind === 'ticked box') (field as PDFCheckBox).check();
      const [{ dict }] = field.acroField.getWidgets();
      if (oc) dict.set(PDFName.of('OC'), oc);
      if (kind.startsWith('bare')) dict.delete(PDFName.of('AP'));
      // As most forms have it: there is no picture for a box that is empty.
      if (kind === 'empty box') dict.lookup(PDFName.of('AP'), PDFDict).lookup(PDFName.of('N'), PDFDict).delete(PDFName.of('Off'));
    }
  for (const [layer, oc] of Object.entries(layers)) {
    const group = made.createRadioGroup(`button, ${layer}`);
    group.addOptionToPage('a', page, { ...place(n), width: 14, height: 14 });
    n += 1;
    if (oc) group.acroField.getWidgets()[0].dict.set(PDFName.of('OC'), oc);
  }
  return doc.save({ updateFieldAppearances: false });
};

const NO_LAYERS = { getOptionalContentConfig: async () => ({ getGroups: () => null }) } as never;
const read = async (annotations: object[]): Promise<FormField[]> =>
  extractFormFields(
    { getAnnotations: async () => annotations } as never,
    { rotation: 90, convertToViewportRectangle: ([x1, y1, x2, y2]: number[]) => [x1, 300 - y1, x2, 300 - y2] } as never,
    'p1',
    NO_LAYERS,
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
    const none = [{ subtype: 'Link' }, { fieldType: 'Sig' }, { fieldType: 'Btn', pushButton: true }];
    expect(await read(none.map(widget))).toEqual([]);
  });

  it('say so when nobody sees them, because they are hidden or have no area, and when they have no name', async () => {
    const nameless = { fieldName: undefined };
    const fields = await read(
      [{ hidden: true }, { rect: [10, 10, 10, 10] }, { rect: [10, 10, 60, 10] }, { rect: [10, 10, 10, 30] }, nameless, { ...nameless, hidden: true }, {}].map(
        widget,
      ),
    );
    expect(fields.map(({ isOff }) => isOff)).toEqual([true, true, true, true, true, true, undefined]);
    expect(fields.map(({ isHidden }) => isHidden)).toEqual([true, true, true, true, undefined, true, undefined]);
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

  it('say what they are for, which their names often do not, and how their answers are turned', async () => {
    const [told, untold] = await read([widget({ alternativeText: ' Your first name ', required: true, rotation: 90 }), widget({ alternativeText: '' })]);
    expect(told).toMatchObject({ name: 'f', label: 'Your first name', required: true, angle: 0 });
    // The page is turned by 90 and the field is not, so it lies on its side.
    expect(untold).toMatchObject({ required: false, angle: 90 });
    expect(untold.label).toBeUndefined();
  });

  it('are none when they cannot be read', async () => {
    expect(await extractFormFields({ getAnnotations: () => Promise.reject(new Error('damaged')) } as never, {} as never, 'p1', NO_LAYERS)).toEqual([]);
  });

  it('say so on a layer that is off, whatever they look like', async () => {
    installEngine();
    editorWith();
    await openBytes(await onLayers());
    const fields = Object.values(openDocument.get().formFields).flat();
    const [off, on] = [/, off/, /, on/].map(layer => fields.filter(({ name }) => layer.test(name)));
    expect(on.map(({ isOff }) => isOff)).toEqual(Array.from({ length: 20 }));
    expect(off).toHaveLength(20);
    expect(off.map(({ isHidden }) => isHidden)).toEqual(off.map(({ isOff }) => isOff));
    // Of these nothing says which layer they are on: pdf.js draws nothing for them, whatever is in them.
    expect(off.filter(({ isOff }) => !isOff).map(({ name }) => name)).toEqual(
      ['bare password', 'bare box'].flatMap(kind => [`${kind}, off`, `${kind}, off by a rule`]),
    );
    expect(openDocument.get().sources[Object.keys(openDocument.get().sources)[0]].pdfjs.annotationStorage.size).toBe(0);
  });

  it('leave the file as it is where they are on a layer that is off, and are in no file of words', async () => {
    installEngine();
    editorWith();
    const bytes = await layered({
      change: doc => {
        for (const field of doc.getForm().getFields()) (field as PDFTextField).setText(`KESTREL in ${field.getName()}`);
        const page = doc.getPage(0);
        doc.getForm().createTextField('seen').addToPage(page, { x: 200, y: 200, width: 100, height: 20 });
      },
    });
    await openBytes(bytes);
    await learnNames();
    const [page] = openDocument.get().pages;
    expect(openDocument.get().formFields[page.id].map(({ name, isOff }) => [name, isOff])).toEqual([
      ['field 1', true],
      ['seen', undefined],
    ]);
    openDocument.get().setFormValue('seen', 'HERON');
    expect(answerWords(exportStateOf(), page).map(({ text }) => text)).toEqual(['HERON']);
    // A new field cannot be called what one is that nobody sees.
    expect(usedNames()).toContain('field 1');
    const form = (await PDFDocument.load(await buildPdf(exportStateOf()))).getForm();
    expect(['field 1', 'seen'].map(name => form.getTextField(name).getText())).toEqual(['KESTREL in field 1', 'HERON']);
  });
});
