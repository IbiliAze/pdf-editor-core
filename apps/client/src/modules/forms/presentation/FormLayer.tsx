////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument, type FormField, type FormValue } from '../../document';
import { useEditor, type PageLayerProps } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useFormView } from '../application/formView';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { currentValue, isChosen, MULTILINE_SIZE } from '../domain/fields';
////////////////////////////////////////////////////////////////////////////////////////??

/** Inputs overlaid on the page's fillable fields. */
export default function FormLayer({ page }: PageLayerProps) {
  const fields = useDocument(s => s.formFields[page.id]);
  // They are out of place on a page that was turned, until it is read again.
  const isRead = useDocument(s => Boolean(s.pageText[page.id]));
  const values = useDocument(s => s.formValues);
  const setFormValue = useDocument(s => s.setFormValue);
  const zoom = useEditor(s => s.zoom);
  const show = useFormView(s => s.show);

  if (!show || !isRead || !fields?.length) return null;

  return (
    <>
      {fields.map(field => (
        <Field key={field.id} field={field} zoom={zoom} value={currentValue(field, values)} onChange={v => setFormValue(field.name, v)} />
      ))}
    </>
  );
}

function Field({ field, zoom, value, onChange }: { field: FormField; zoom: number; value: FormValue; onChange: (v: FormValue) => void }) {
  const style: React.CSSProperties = {
    left: field.rect.x * zoom,
    top: field.rect.y * zoom,
    width: field.rect.w * zoom,
    height: field.rect.h * zoom,
    fontSize: (field.multiline ? MULTILINE_SIZE : Math.min(16, field.rect.h * 0.62)) * zoom,
  };
  const stop = (e: React.PointerEvent) => e.stopPropagation();

  if (field.type === 'checkbox' || field.type === 'radio') {
    const checked = isChosen(field, value);
    return (
      <button
        className={`form-check${checked ? ' checked' : ''}`}
        style={style}
        title={field.name}
        disabled={field.readOnly}
        onPointerDown={stop}
        onClick={() => (field.type === 'radio' ? onChange(checked ? '' : (field.exportValue ?? 'Yes')) : onChange(!checked))}
      >
        {checked ? '✓' : ''}
      </button>
    );
  }

  if (field.type === 'combo' || field.type === 'list') {
    const selected = Array.isArray(value) ? value[0] : String(value ?? '');
    return (
      <select
        className="form-input"
        style={style}
        title={field.name}
        disabled={field.readOnly}
        value={selected}
        onPointerDown={stop}
        onChange={e => onChange(field.type === 'list' ? [e.target.value] : e.target.value)}
      >
        <option value="" />
        {field.options?.map(o => (
          <option key={o.value} value={o.value}>
            {o.label || o.value}
          </option>
        ))}
      </select>
    );
  }

  if (field.multiline) {
    return (
      <textarea
        className="form-input"
        style={style}
        title={field.name}
        readOnly={field.readOnly}
        maxLength={field.maxLen}
        value={String(value ?? '')}
        onPointerDown={stop}
        onChange={e => onChange(e.target.value)}
      />
    );
  }

  return (
    <input
      className="form-input"
      style={style}
      title={field.name}
      readOnly={field.readOnly}
      maxLength={field.maxLen}
      value={String(value ?? '')}
      onPointerDown={stop}
      onChange={e => onChange(e.target.value)}
    />
  );
}
