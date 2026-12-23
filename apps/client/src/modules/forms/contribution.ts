////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IconForms } from '@eightmile/icons/dynamic';
import { createElement } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../document';
import { boxGeometry, editor, pageInView, type Command, type Contribution, type ElementKind, type ToolDef } from '../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { usedNames } from './application/fieldNames';
import { addField, chooseKind, FIELD_TOOL, fieldTool, useFieldTool } from './application/fieldTool';
import { fillIn, heldField, holdField, removeFromFile } from './application/fileFields';
import { makeWay } from './application/makeWay';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { asFormField, FIELD_KINDS, isTicked, turned, typeSizeOf, type FieldElement } from './domain/fieldElement';
import { renamedCopies } from './domain/names';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { addedWords, answerWords } from './infrastructure/answerWords';
import { fillForm } from './infrastructure/fillForm';
import { finishFields, writeField } from './infrastructure/newFields';
import { extractFormFields } from './infrastructure/readFields';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import FieldSection from './presentation/FieldSection';
import FieldView from './presentation/FieldView';
import FlattenField from './presentation/FlattenField';
import FormFieldsSection from './presentation/FormFieldsSection';
import FormLayer from './presentation/FormLayer';
import KindBar from './presentation/KindBar';
////////////////////////////////////////////////////////////////////////////////////////??

/** What is ticked is as large as its box, and what somebody signs a box with is not ours to set. */
const hasType = (el: FieldElement): boolean => !isTicked(el) && el.kind !== 'signature';

const fieldKind: ElementKind<FieldElement> = {
  type: 'field',
  layer: 30,
  annotation: true,
  render: (el, ctx) => createElement(FieldView, { el, ctx }),
  draw: writeField,
  ...boxGeometry<FieldElement>(),
  rotatePage: turned,
  open: fillIn,
  formField: asFormField,
  hasWordsFrom: el => (el.heard ?? []).map(({ pageId = el.pageId }) => pageId),
  copied: (copies, there) => renamedCopies(copies, there, usedNames()),
  style: el => ({ ...(hasType(el) && { size: typeSizeOf(el) }), color: el.color }),
  restyle: (el, { size, color = el.color }) => {
    const set = hasType(el) && size !== undefined && size !== typeSizeOf(el) ? { size } : {};
    return color === el.color && !('size' in set) ? el : { ...el, color, ...set };
  },
};

const fieldToolDef: ToolDef = {
  id: FIELD_TOOL,
  label: 'Form field',
  icon: IconForms,
  group: 'insert',
  order: 24,
  task: 'create-form',
  behaviour: fieldTool,
  hasBar: true,
  hint: 'Choose a kind of field under the pages, then click where it goes, or drag to size it. Drag one to move it, and double-click it to fill it in.',
};

const hasDocument = (): boolean => openDocument.get().pages.length > 0;

const commands: Command[] = [
  ...FIELD_KINDS.map(({ kind, one }): Command => ({
    id: `field-${kind}`,
    label: `Add a ${one} to this page`,
    words: 'form fillable input question answer builder',
    order: 32,
    enabled: hasDocument,
    run: () => {
      const seen = pageInView();
      if (!seen) return;
      // The tool comes with it: with it in hand a field is moved, and the next one is put down.
      editor.get().setTool(FIELD_TOOL);
      chooseKind(kind);
      addField(kind, seen);
    },
  })),
  {
    id: 'take-field-away',
    label: 'Take this field out of the file',
    words: 'form remove delete',
    order: 21,
    enabled: () => heldField() !== null && !editor.get().selectedIds.length,
    run: () => {
      const field = heldField();
      if (field) removeFromFile(field);
    },
  },
];

export const forms: Contribution = {
  name: 'forms',
  elements: [fieldKind],
  tools: [fieldToolDef],
  commands,
  hosts: [{ name: 'field-kinds', over: 'desk', Component: KindBar }],
  pageReaders: [{ name: 'forms', read: async (pdfPage, viewport, page, doc) => ({ fields: await extractFormFields(pdfPage, viewport, page.id, doc) }) }],
  pageLayers: [{ name: 'forms', order: 10, Component: FormLayer }],
  pageWords: [
    { name: 'answers', beneath: true, read: answerWords },
    { name: 'added-answers', read: addedWords },
  ],
  sections: [
    { panel: 'style', name: 'field', order: 10, Component: FieldSection },
    { panel: 'document', name: 'form-fields', order: 10, Component: FormFieldsSection },
  ],
  downloadFields: [{ name: 'flatten', order: 50, exporters: ['pdf'], Component: FlattenField }],
  exportSteps: [
    { name: 'form', at: 'beforeDrawing', order: 10, run: fillForm },
    { name: 'new-fields', at: 'finalize', order: 20, run: finishFields },
  ],
  makeWay,
  onDocumentClosed: () => {
    useFieldTool.setState(useFieldTool.getInitialState(), true);
    holdField(null);
  },
};
