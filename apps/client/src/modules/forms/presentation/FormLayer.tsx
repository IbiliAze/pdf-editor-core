////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { FocusEvent, KeyboardEvent, PointerEvent } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument, type FormField, type FormValue, type Rect } from '../../document';
import { editor, fieldsOn, STYLE_PANEL, useEditor, type PageLayerProps } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { isRemoved, redactedParts } from '../application/covered';
import { FIELD_TOOL } from '../application/fieldTool';
import { holdField } from '../application/fileFields';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { asText, currentValue, isChosen, saidOfField } from '../domain/fields';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './FormLayer.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { boxOf } from './boxOf';
////////////////////////////////////////////////////////////////////////////////////////??

const NONE: Record<string, FormField[]> = {};

/** What is to be filled in on a page, where the page has it: the fields of the file, and those that were added. */
export default function FormLayer({ page, elements }: PageLayerProps) {
  const formFields = useDocument(s => s.formFields);
  // Those of the file are out of place on a page that was turned, until it is read again.
  const isRead = useDocument(s => Boolean(s.pageText[page.id]));
  const parts = useDocument(s => s.parts);
  const values = useDocument(s => s.formValues);
  const setFormValue = useDocument(s => s.setFormValue);
  const zoom = useEditor(s => s.zoom);
  const isShown = useEditor(s => s.showFields);
  // With these tools a field that was added is a thing to be moved. With any other it is one to be filled in.
  const isArranging = useEditor(s => s.tool === 'select' || s.tool === FIELD_TOOL);

  if (!isShown) return null;
  const fields = fieldsOn(page, { formFields: isRead ? formFields : NONE, parts, elements }).filter(({ isOff }) => !isOff);
  if (!fields.length) return null;

  return (
    <>
      {fields.map(field => {
        const redacted = redactedParts(field, elements);
        if (isRemoved(field, redacted)) return null;
        return [
          <Field
            key={field.id}
            field={field}
            said={saidOfField(field, fields)}
            zoom={zoom}
            isArranging={isArranging && field.elementId !== undefined}
            value={currentValue(field, values)}
            onChange={value => setFormValue(field.name, value)}
          />,
          ...redacted.map((part, i) => <Redacted key={`${field.id}-${i}`} part={part} zoom={zoom} />),
        ];
      })}
    </>
  );
}

/** A field to type in lies over the page, and would show what a redaction under it takes away. */
const Redacted = ({ part: { x, y, w, h }, zoom }: { part: Rect; zoom: number }) => (
  <div className={classes.redacted} style={{ left: x * zoom, top: y * zoom, width: w * zoom, height: h * zoom }} />
);

interface FieldProps {
  field: FormField;
  said: string;
  zoom: number;
  isArranging: boolean;
  value: FormValue;
  onChange: (value: FormValue) => void;
}

function Field({ field, said, zoom, isArranging, value, onChange }: FieldProps) {
  const { type, name, readOnly, required = false, hint, elementId } = field;
  const isTick = type === 'checkbox' || type === 'radio';

  const own = {
    className: `${classes.field} ${isTick ? classes.check : ''}`,
    style: boxOf(field, zoom),
    'data-field': field.id,
    'data-round': type === 'radio' || undefined,
    'data-arranged': isArranging || undefined,
    // What it is for, where the form says it. A name is often a row of numbers and brackets, and is no use to anybody.
    title: field.label && !elementId ? field.label : name,
    'aria-label': said,
    onPointerDown: (event: PointerEvent) => event.stopPropagation(),
    onFocus: (_event: FocusEvent) => {
      if (elementId === undefined) {
        holdField(field);
        editor.set({ selectedIds: [] });
      } else if (isArranging) editor.set({ selectedIds: [elementId] });
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== 'Escape' || !isArranging) return;
      // It stays selected, and the arrow keys move it from there.
      event.stopPropagation();
      event.currentTarget.blur();
    },
  };
  const isRequired = required || undefined;

  if (type === 'signature')
    return (
      <button {...own} type="button" className={`${own.className} ${classes.signature}`} onClick={() => editor.get().openPanel(STYLE_PANEL)}>
        {hint}
      </button>
    );

  if (isTick) {
    const isOn = isChosen(field, value);
    const other = type === 'radio' ? (isOn ? '' : (field.exportValue ?? 'Yes')) : !isOn;
    return (
      <button
        {...own}
        type="button"
        role={type}
        aria-checked={isOn}
        aria-required={type === 'checkbox' ? isRequired : undefined}
        aria-readonly={readOnly || undefined}
        disabled={readOnly && !isArranging}
        onClick={() => {
          if (!readOnly) onChange(other);
        }}
      >
        {isOn && (type === 'radio' ? <span className={classes.dot} /> : '✓')}
      </button>
    );
  }

  if (type === 'combo' || type === 'list') {
    const isEmpty = !asText(value);
    return (
      <select
        {...own}
        style={isEmpty ? { ...own.style, color: undefined } : own.style}
        aria-required={isRequired}
        disabled={readOnly && !isArranging}
        value={asText(value)}
        data-empty={isEmpty || undefined}
        onChange={event => {
          if (!readOnly) onChange(type === 'list' ? [event.target.value] : event.target.value);
        }}
      >
        <option value="">{hint}</option>
        {field.options?.map(option => (
          <option key={option.value} value={option.value}>
            {option.label || option.value}
          </option>
        ))}
      </select>
    );
  }

  const written = {
    ...own,
    'aria-required': isRequired,
    placeholder: hint,
    readOnly,
    maxLength: field.maxLen,
    value: String(value),
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  };
  return field.multiline ? <textarea {...written} /> : <input {...written} />;
}
